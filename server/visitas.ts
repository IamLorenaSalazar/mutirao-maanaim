// Visitas do site: soma tudo num resumo por dia, guardado no Netlify Blobs (no computador, em .data/visitas).
// Não usa a planilha (não disputa a fila das inscrições) e não guarda dados pessoais.

import { promises as fs } from 'node:fs';
import path from 'node:path';
import { abrirLoja } from './lojas';
import { ORDEM_TELAS, TELAS_VISITA, type EventoVisita, type ResumoVisitas } from '../shared/visitas';

interface SessaoDia {
  i: number; // início
  u: number; // último sinal
  d: string; // dispositivo
  o: string; // origem
  t: string; // tela atual
  tt?: number; // hora do aviso que definiu a tela atual (avisos antigos que chegam atrasados não a mudam)
  v: string[]; // telas por onde passou
  e: 0 | 1; // enviou
}
interface Dia {
  sessoes: Record<string, SessaoDia>;
  min: Record<string, { v: number; e: number }>; // "HH:MM" → visitas novas e envios
  envios: number;
  erros: number;
  esperas: number;
}
const diaVazio = (): Dia => ({ sessoes: {}, min: {}, envios: 0, erros: 0, esperas: 0 });
const LIMITE_SESSOES = 30000;

// ---------------------------------------------------------------- onde guardar
interface Loja {
  ler(chave: string): Promise<{ dados: Dia; etag: string } | null>;
  /** Grava só se ninguém mudou desde a leitura (etag) ou, sem etag, só se ainda não existir. */
  gravar(chave: string, dados: Dia, etag: string | null): Promise<boolean>;
}

function lojaNetlify(): Loja | null {
  let loja;
  try {
    loja = abrirLoja('mutirao-visitas');
  } catch {
    return null;
  }
  return {
    async ler(chave) {
      const r = await loja.getWithMetadata(chave, { type: 'json' });
      return r ? { dados: r.data as Dia, etag: r.etag ?? '' } : null;
    },
    async gravar(chave, dados, etag) {
      const r = await loja.setJSON(chave, dados, etag ? { onlyIfMatch: etag } : { onlyIfNew: true });
      return (r as { modified?: boolean })?.modified !== false;
    },
  };
}

/** No computador: arquivos em .data/visitas, com a mesma regra de "só grava se ninguém mudou". */
function lojaLocal(): Loja {
  const pasta = path.resolve(process.cwd(), '.data', 'visitas');
  // Fila única no processo: "ler e conferir antes de gravar" fica atômico, como no Netlify Blobs.
  const g = globalThis as unknown as { __mmFilaVisitas?: Promise<unknown> };
  const emFila = <T,>(fn: () => Promise<T>) => {
    const p = (g.__mmFilaVisitas ?? Promise.resolve()).then(fn, fn);
    g.__mmFilaVisitas = p.catch(() => undefined);
    return p;
  };
  const arquivo = (c: string) => path.join(pasta, c.replace(/[^\w-]/g, '_') + '.json');
  return {
    ler: (chave) =>
      emFila(async () => {
        try {
          return JSON.parse(await fs.readFile(arquivo(chave), 'utf8'));
        } catch {
          return null;
        }
      }),
    gravar: (chave, dados, etag) =>
      emFila(async () => {
        let atual: { etag: string } | null = null;
        try {
          atual = JSON.parse(await fs.readFile(arquivo(chave), 'utf8'));
        } catch {
          atual = null;
        }
        if (etag ? atual?.etag !== etag : atual) return false;
        await fs.mkdir(pasta, { recursive: true });
        await fs.writeFile(arquivo(chave), JSON.stringify({ dados, etag: String(Date.now()) + Math.random().toString(36).slice(2, 6) }));
        return true;
      }),
  };
}

let lojaAtual: Loja | null = null;
const loja = () => (lojaAtual ??= lojaNetlify() ?? lojaLocal());

// ---------------------------------------------------------------- horário de Brasília
const fmt = new Intl.DateTimeFormat('pt-BR', {
  timeZone: 'America/Sao_Paulo', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
});
function partes(ms: number) {
  const p = Object.fromEntries(fmt.formatToParts(new Date(ms)).map((x) => [x.type, x.value]));
  return { dia: `${p.year}-${p.month}-${p.day}`, minuto: `${p.hour}:${p.minute}`, hora: p.hour };
}

// ---------------------------------------------------------------- somar eventos
function somar(dia: Dia, ev: EventoVisita, ts: number) {
  const { minuto } = partes(ts);
  let s = dia.sessoes[ev.s];
  if (!s) {
    if (Object.keys(dia.sessoes).length >= LIMITE_SESSOES) return;
    s = dia.sessoes[ev.s] = { i: ts, u: ts, d: ev.dispositivo ?? 'celular', o: ev.origem ?? 'direto', t: 'inicio', v: [], e: 0 };
    (dia.min[minuto] ??= { v: 0, e: 0 }).v++;
  }
  s.u = Math.max(s.u, ts);
  if (ev.tela) {
    // Depois do envio, só um aviso estritamente mais novo muda a tela (empates de horário não contam).
    const maisNovo = s.e ? ts > (s.tt ?? 0) && ev.tipo === 'tela' : ts >= (s.tt ?? 0);
    if (maisNovo) {
      s.t = ev.tela;
      s.tt = ts;
    }
    if (!s.v.includes(ev.tela)) s.v.push(ev.tela);
  }
  if (ev.tipo === 'envio_ok' && !s.e) {
    s.e = 1;
    s.t = 'status';
    s.tt = ts;
    dia.envios++;
    (dia.min[minuto] ??= { v: 0, e: 0 }).e++;
  }
  if (ev.tipo === 'envio_erro') dia.erros++;
  if (ev.tipo === 'espera') dia.esperas++;
}

// Cada cópia do servidor junta os eventos e grava a cada ~3 s (menos escritas, mesmo com muita gente).
let pendentes: { ev: EventoVisita; ts: number }[] = [];
let ultimaGravacao = 0;
let gravando: Promise<void> | null = null;

async function gravarPendentes() {
  if (!pendentes.length) return;
  const lote = pendentes;
  pendentes = [];
  const porDia = new Map<string, typeof lote>();
  for (const x of lote) {
    const d = partes(x.ts).dia;
    porDia.set(d, [...(porDia.get(d) ?? []), x]);
  }
  for (const [d, eventos] of porDia) {
    let ok = false;
    for (let tentativa = 0; tentativa < 8 && !ok; tentativa++) {
      const atual = await loja().ler(`dia-${d}`);
      const dia = atual?.dados ?? diaVazio();
      for (const x of eventos) somar(dia, x.ev, x.ts);
      ok = await loja().gravar(`dia-${d}`, dia, atual?.etag ?? null);
      if (!ok) await new Promise((r) => setTimeout(r, 40 + Math.random() * 120 * (tentativa + 1)));
    }
    if (!ok) pendentes.push(...eventos); // tenta de novo na próxima vez
  }
  ultimaGravacao = Date.now();
}

async function gravarAgora() {
  while (gravando) await gravando;
  gravando = gravarPendentes().finally(() => (gravando = null));
  await gravando;
}

/**
 * Recebe eventos do site. Envios (sucesso/erro) são gravados na hora; o resto vai em lote
 * a cada ~2 s por cópia do servidor, para não gravar a cada sinal de "ainda estou aqui".
 */
export async function registrarVisitas(eventos: EventoVisita[]) {
  const ts = Date.now();
  for (const ev of eventos) pendentes.push({ ev, ts });
  const importante = eventos.some((e) => e.tipo === 'envio_ok' || e.tipo === 'envio_erro' || e.tipo === 'visita');
  if (importante || Date.now() - ultimaGravacao >= 2000) await gravarAgora();
}

// ---------------------------------------------------------------- resumo para o painel
export async function resumoVisitas(diaPedido?: string): Promise<ResumoVisitas> {
  await gravarAgora();
  const agoraMs = Date.now();
  const hoje = partes(agoraMs).dia;
  const diaChave = diaPedido && /^\d{4}-\d{2}-\d{2}$/.test(diaPedido) ? diaPedido : hoje;
  const dia = (await loja().ler(`dia-${diaChave}`))?.dados ?? diaVazio();
  const sessoes = Object.values(dia.sessoes);
  const ehHoje = diaChave === hoje;

  const online = ehHoje ? sessoes.filter((s) => s.u >= agoraMs - 70_000) : [];
  const contar = (lista: string[]) => {
    const m = new Map<string, number>();
    for (const x of lista) m.set(x, (m.get(x) ?? 0) + 1);
    return [...m.entries()].sort((a, b) => b[1] - a[1]);
  };
  const nomeTela = (t: string) => TELAS_VISITA[t] ?? TELAS_VISITA.outras;
  const porTela = ORDEM_TELAS.map((t) => [nomeTela(t), online.filter((s) => (TELAS_VISITA[s.t] ? s.t : 'outras') === t).length] as [string, number]).filter(([, n]) => n > 0);

  const passou = (s: SessaoDia, t: string) => s.v.includes(t);
  // Desistências: não enviou, saiu há mais de 5 min, depois de pelo menos digitar o CPF. Conta a tela mais adiante a que chegou.
  const desistiram = sessoes.filter((s) => !s.e && s.u < agoraMs - 5 * 60_000 && s.v.some((t) => t !== 'inicio'));
  const maisAdiante = (s: SessaoDia) => s.v.reduce((m, t) => (ORDEM_TELAS.indexOf(t) > ORDEM_TELAS.indexOf(m) ? t : m), 'inicio');

  const minutos: ResumoVisitas['porMinuto'] = [];
  const base = ehHoje ? agoraMs : Date.parse(`${diaChave}T23:59:00-03:00`);
  for (let k = 59; k >= 0; k--) {
    const p = partes(base - k * 60_000);
    const m = p.dia === diaChave ? dia.min[p.minuto] : undefined;
    minutos.push({ minuto: p.minuto, visitas: m?.v ?? 0, envios: m?.e ?? 0 });
  }
  const horas = new Map<string, { v: number; e: number }>();
  for (const [m, x] of Object.entries(dia.min)) {
    const h = m.slice(0, 2);
    const a = horas.get(h) ?? { v: 0, e: 0 };
    horas.set(h, { v: a.v + x.v, e: a.e + x.e });
  }

  return {
    dia: diaChave,
    agora: { online: online.length, porTela, porDispositivo: contar(online.map((s) => s.d)) },
    dia_total: {
      visitantes: sessoes.length,
      chegaramCpf: sessoes.filter((s) => passou(s, 'cpf')).length,
      comecaramFormulario: sessoes.filter((s) => passou(s, 'dados')).length,
      chegaramConferir: sessoes.filter((s) => passou(s, 'conferir')).length,
      enviaram: sessoes.filter((s) => s.e).length,
      envios: dia.envios,
      erros: dia.erros,
      esperas: dia.esperas,
    },
    desistencias: contar(desistiram.map((s) => nomeTela(maisAdiante(s)))),
    porMinuto: minutos,
    porHora: [...horas.entries()].sort().map(([hora, x]) => ({ hora: `${hora}h`, visitas: x.v, envios: x.e })),
    origens: contar(sessoes.map((s) => s.o)),
    dispositivos: contar(sessoes.map((s) => s.d)),
    atualizado_em: new Date(agoraMs).toISOString(),
  };
}
