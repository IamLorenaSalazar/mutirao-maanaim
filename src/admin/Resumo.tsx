import { useMemo, useState, type ReactNode } from 'react';
import {
  ArrowDown, ArrowUp, ArrowUpDown, Bus, Download, FileText, LayoutDashboard, ListChecks, Pencil, RefreshCw, RotateCcw, Save, Users, X,
} from 'lucide-react';
import {
  CHEGADAS, DEMAIS_VAZIO, lerOrdemResumo, PERFIL_ADMIN, TIPOS_IDA,
  type ChaveChegada, type DemaisLocalidades, type Inscricao, type OrdemResumo,
} from '../../shared/tipos';
import { dataISOparaBR } from '../../shared/validacao';
import { chamar, mensagemDe } from '../api';
import { Aviso, Botao, Campo, Carregando, Cartao, cx, Entrada } from '../components/ui';
import type { ContextoPainel } from './Painel';
import { ativas, baixarExcel, horaCurta, usarInscricoes } from './comum';
import { extrasDoPainel } from './Inscricoes';
import { tipoComOpcoes } from '../../shared/campos';
import type { LinhaRelatorio } from './relatorioPdf';

// ---------------------------------------------------------------- dados

type Linhas = [string, number][];

function contar<I>(lista: I[], chave: (i: I) => string): Linhas {
  const m = new Map<string, number>();
  for (const i of lista) {
    const k = chave(i);
    if (k) m.set(k, (m.get(k) ?? 0) + 1);
  }
  return [...m.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'pt-BR'));
}

const soma = (l: Linhas) => l.reduce((s, [, n]) => s + n, 0);
const nomePonto = (i: Inscricao) => [i.municipio_embarque, i.ponto_embarque].filter(Boolean).join(' • ') || 'Ponto não informado';
const vans = (pessoas: number, lugares: number) => (pessoas ? Math.ceil(pessoas / lugares) : 0);
const textoVans = (n: number) => `${n} ${n === 1 ? 'van' : 'vans'}`;

interface GrupoVan {
  titulo: string;
  total: number;
  linhas: Linhas;
}

// ---------------------------------------------------------------- seções e cards

const SECOES = [
  { id: 'visao', titulo: 'Visão geral', icone: LayoutDashboard },
  { id: 'transporte', titulo: 'Chegada e transporte', icone: Bus },
  { id: 'pessoas', titulo: 'Equipes e habilidades', icone: Users },
  { id: 'extras', titulo: 'Perguntas extras', icone: ListChecks },
] as const;
type IdSecao = (typeof SECOES)[number]['id'];


interface Card {
  id: string;
  secao: IdSecao;
  titulo: string;
  /** Cabeçalho da tabela no PDF. */
  colunas: [string, string];
  /** Ocupa a largura toda da seção. */
  largo?: boolean;
  tela: ReactNode;
  relatorio: LinhaRelatorio[];
}

/** Ordena pelos ids salvos; o que não estiver na lista vai para o fim, na ordem padrão. */
function aplicarOrdem<T extends { id: string }>(itens: readonly T[], ordem: string[]): T[] {
  const pos = new Map(ordem.map((id, i) => [id, i]));
  return itens
    .map((item, i) => ({ item, chave: pos.get(item.id) ?? 1000 + i }))
    .sort((a, b) => a.chave - b.chave)
    .map((x) => x.item);
}

const linhasSimples = (l: Linhas, comTotal = true): LinhaRelatorio[] =>
  l.length ? [...l.map(([rotulo, valor]) => ({ rotulo, valor })), ...(comTotal ? [{ rotulo: 'Total', valor: soma(l), total: true }] : [])] : [{ rotulo: 'Nenhum dado ainda', valor: '' }];

// ---------------------------------------------------------------- peças visuais

function CaixaCard({ titulo, extra, children }: { titulo: string; extra?: ReactNode; children: ReactNode }) {
  return (
    <Cartao className="h-full space-y-3 !rounded-2xl !border-slate-200/80 !bg-white !p-5 !shadow-sm">
      <div className="flex items-start justify-between gap-3">
        <h3 className="text-base font-bold text-slate-900">{titulo}</h3>
        {extra}
      </div>
      {children}
    </Cartao>
  );
}

const Selo = ({ children }: { children: ReactNode }) => (
  <span className="shrink-0 rounded-lg bg-amber-100 px-2.5 py-1 text-xs font-bold text-amber-800">{children}</span>
);

const Vazio = () => <p className="text-slate-500">Nenhum dado ainda.</p>;

function Barras({ linhas, limite, total, detalhe }: { linhas: Linhas; limite?: number; total?: boolean; detalhe?: Record<string, string> }) {
  const [todas, setTodas] = useState(false);
  if (!linhas.length) return <Vazio />;
  const maior = Math.max(...linhas.map(([, n]) => n));
  const visiveis = limite && !todas ? linhas.slice(0, limite) : linhas;
  return (
    <div>
      <ul className="divide-y divide-slate-100">
        {visiveis.map(([k, n]) => (
          <li key={k} className="flex items-start gap-3 py-2">
            <div className="min-w-0 flex-1 text-slate-700">
              <span className="block">{k}</span>
              {detalhe?.[k] && <span className="block text-xs text-slate-500">{detalhe[k]}</span>}
              <span className="mt-1 block h-1.5 overflow-hidden rounded-full bg-slate-100" aria-hidden>
                <span className="block h-full rounded-full bg-primaria/70" style={{ width: `${maior ? Math.round((n / maior) * 100) : 0}%` }} />
              </span>
            </div>
            <span className="w-10 text-right font-bold tabular-nums">{n}</span>
          </li>
        ))}
        {total && (
          <li className="flex justify-between py-2">
            <span className="font-semibold">Total</span>
            <span className="font-extrabold tabular-nums">{soma(linhas)}</span>
          </li>
        )}
      </ul>
      {limite && linhas.length > limite && (
        <button type="button" onClick={() => setTodas(!todas)} className="mt-1 min-h-10 font-semibold text-secundaria">
          {todas ? 'Mostrar menos' : `Ver todas (${linhas.length})`}
        </button>
      )}
    </div>
  );
}

function Etiquetas({ linhas }: { linhas: Linhas }) {
  if (!linhas.length) return <Vazio />;
  return (
    <div className="flex flex-wrap gap-2">
      {linhas.map(([k, n]) => (
        <span key={k} className="rounded-lg bg-slate-100 px-2.5 py-1 text-sm text-slate-700">
          {k} <b className="tabular-nums text-slate-900">{n}</b>
        </span>
      ))}
    </div>
  );
}

function Grupos({ grupos, lugares }: { grupos: GrupoVan[]; lugares: number }) {
  if (!grupos.length) return <Vazio />;
  return (
    <div className="space-y-3">
      {grupos.map((g) => (
        <div key={g.titulo}>
          <div className="flex justify-between rounded-lg bg-slate-100 px-3 py-2 font-semibold text-slate-900">
            <span>{g.titulo}</span>
            <span className="tabular-nums">{g.total} • {textoVans(vans(g.total, lugares))}</span>
          </div>
          <ul className="divide-y divide-slate-100">
            {g.linhas.map(([ponto, n]) => (
              <li key={ponto} className="flex justify-between gap-3 py-2 pl-3 text-slate-700">
                <span>{ponto}</span>
                <span className="font-bold tabular-nums text-slate-900">{n}</span>
              </li>
            ))}
          </ul>
        </div>
      ))}
    </div>
  );
}

const rotuloChegada = (c: string) => c.replace('Chegarei ', '').replace(/^./, (l) => l.toUpperCase());
const somaChegadas = (d: DemaisLocalidades) => Object.values(d.chegadas).reduce((s, n) => s + n, 0);
const plural = (n: number, um: string, varios: string) => `${n} ${n === 1 ? um : varios}`;

interface PropsNumeros {
  regiao: string;
  /** Inscrições da região pelo app (ativas ou só confirmadas, conforme o filtro). */
  daRegiao: number;
  demais: DemaisLocalidades;
  pendentes: number;
  confirmadas: number;
  canceladas: number;
  soConfirmadas: boolean;
  /** Presente quando a pessoa pode editar os números das demais localidades. */
  aoSalvarDemais?: (d: DemaisLocalidades) => Promise<void>;
}

function Numeros({ regiao, daRegiao, demais, pendentes, confirmadas, canceladas, soConfirmadas, aoSalvarDemais }: PropsNumeros) {
  const [editando, setEditando] = useState(false);
  const total = daRegiao + demais.total;
  const pct = (n: number) => (total ? Math.round((n / total) * 100) : 0);
  const somaPrevisao = somaChegadas(demais);
  const itens = [
    { rotulo: 'Total de inscritos', valor: total, nota: `${regiao} + demais localidades`, destaque: true },
    { rotulo: `Total ${regiao}`, valor: daRegiao, nota: `${soConfirmadas ? 'confirmadas' : 'inscrições ativas'} pelo app · ${pct(daRegiao)}%` },
    { rotulo: 'Total demais localidades', valor: demais.total, nota: `informado pela organização · ${pct(demais.total)}%` },
  ];
  return (
    <div className="space-y-3">
      <div className="grid gap-3 sm:grid-cols-3">
        {itens.map((i) => (
          <div key={i.rotulo} className={cx('rounded-xl p-4', i.destaque ? 'bg-primaria/5 ring-1 ring-primaria/15' : 'bg-slate-50')}>
            <p className="text-sm font-medium text-slate-500">{i.rotulo}</p>
            <p className={cx('font-destaque text-3xl font-extrabold tracking-tight tabular-nums', i.destaque ? 'text-primaria' : 'text-slate-900')}>{i.valor}</p>
            <p className="text-xs font-medium text-slate-400">{i.nota}</p>
          </div>
        ))}
      </div>
      {total > 0 && (
        <>
          <div className="flex h-2.5 overflow-hidden rounded-full bg-slate-100" aria-hidden>
            <span className="bg-primaria" style={{ width: `${pct(daRegiao)}%` }} />
            <span className="bg-amber-500" style={{ width: `${pct(demais.total)}%` }} />
          </div>
          <div className="flex flex-wrap gap-4 text-xs text-slate-500">
            <span className="flex items-center gap-1.5"><span className="size-2.5 rounded-sm bg-primaria" /> {regiao}</span>
            <span className="flex items-center gap-1.5"><span className="size-2.5 rounded-sm bg-amber-500" /> Demais localidades</span>
          </div>
        </>
      )}
      <p className="text-sm text-slate-600">
        <b>{regiao} pelo app:</b> {plural(pendentes, 'pendente', 'pendentes')} · {plural(confirmadas, 'confirmada', 'confirmadas')} ·{' '}
        {canceladas} {canceladas === 1 ? 'cancelada ou recusada' : 'canceladas ou recusadas'} (fora da conta)
      </p>
      {demais.total > 0 && somaPrevisao !== demais.total && !editando && (
        <Aviso tipo="alerta">
          A previsão de chegada das demais localidades soma {somaPrevisao}, mas o total informado é {demais.total}.
        </Aviso>
      )}
      {aoSalvarDemais && !editando && (
        <Botao variante="secundario" onClick={() => setEditando(true)}>
          <Pencil className="size-4" aria-hidden /> Preencher demais localidades
        </Botao>
      )}
      {aoSalvarDemais && editando && (
        <EditorDemais inicial={demais} aoCancelar={() => setEditando(false)}
          aoSalvar={async (d) => { await aoSalvarDemais(d); setEditando(false); }} />
      )}
    </div>
  );
}

function EditorDemais({ inicial, aoSalvar, aoCancelar }: {
  inicial: DemaisLocalidades; aoSalvar: (d: DemaisLocalidades) => Promise<void>; aoCancelar: () => void;
}) {
  // Guardado como texto para o campo poder ficar vazio enquanto a pessoa digita.
  const [total, setTotal] = useState(inicial.total ? String(inicial.total) : '');
  const [chegadas, setChegadas] = useState<Record<ChaveChegada, string>>(
    Object.fromEntries(Object.entries(inicial.chegadas).map(([k, n]) => [k, n ? String(n) : ''])) as Record<ChaveChegada, string>,
  );
  const [salvando, setSalvando] = useState(false);
  const [erro, setErro] = useState('');
  const numero = (t: string) => Math.max(0, Math.floor(Number(t) || 0));
  const somaPrevisao = Object.values(chegadas).reduce((s, t) => s + numero(t), 0);
  const totalN = numero(total);
  const soDigitos = (t: string) => t.replace(/\D/g, '').slice(0, 6);

  async function salvar() {
    setSalvando(true);
    setErro('');
    try {
      await aoSalvar({
        total: totalN,
        chegadas: Object.fromEntries(Object.entries(chegadas).map(([k, t]) => [k, numero(t)])) as Record<ChaveChegada, number>,
      });
    } catch (e) {
      setErro(mensagemDe(e));
    } finally {
      setSalvando(false);
    }
  }

  return (
    <div className="space-y-4 rounded-2xl border border-slate-200 bg-slate-50 p-4">
      <div>
        <h4 className="font-bold text-slate-900">Demais localidades</h4>
        <p className="text-sm text-slate-600">Voluntários de fora da região que não se inscrevem pelo app. Os números valem para todos os usuários do painel.</p>
      </div>
      <Campo rotulo="Total de voluntários das demais localidades" id="demais-total">
        <Entrada id="demais-total" inputMode="numeric" value={total} placeholder="0" className="max-w-40"
          onChange={(e) => setTotal(soDigitos(e.target.value))} />
      </Campo>
      <fieldset className="space-y-2">
        <legend className="font-semibold text-slate-800">Previsão de horário de chegada</legend>
        <div className="grid gap-3 sm:grid-cols-2">
          {(Object.entries(CHEGADAS) as [ChaveChegada, string][]).map(([k, c]) => (
            <label key={k} className="flex items-center justify-between gap-3 rounded-xl bg-white px-3 py-2">
              <span className="text-slate-700">{rotuloChegada(c)}</span>
              <Entrada inputMode="numeric" value={chegadas[k]} placeholder="0" className="!w-24 text-right"
                aria-label={`Pessoas das demais localidades: ${rotuloChegada(c)}`}
                onChange={(e) => setChegadas((x) => ({ ...x, [k]: soDigitos(e.target.value) }))} />
            </label>
          ))}
        </div>
        <p className={cx('text-sm', somaPrevisao === totalN ? 'text-slate-500' : 'font-semibold text-amber-700')}>
          Soma da previsão: {somaPrevisao}
          {somaPrevisao !== totalN && ` (o total informado é ${totalN})`}
          {somaPrevisao !== totalN && somaPrevisao > 0 && (
            <button type="button" className="ml-2 font-semibold text-secundaria underline" onClick={() => setTotal(String(somaPrevisao))}>
              Usar a soma como total
            </button>
          )}
        </p>
      </fieldset>
      {erro && <Aviso tipo="erro">{erro}</Aviso>}
      <div className="flex flex-col gap-2 sm:flex-row">
        <Botao onClick={salvar} carregando={salvando}><Save className="size-4" aria-hidden /> Salvar</Botao>
        <Botao variante="fantasma" onClick={aoCancelar} disabled={salvando}>Cancelar</Botao>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------- tela

export default function Resumo({ ctx }: { ctx: ContextoPainel }) {
  const { lista, erro, carregar, carregando, atualizadoEm } = usarInscricoes(ctx.evento?.id);
  const [soConfirmadas, setSoConfirmadas] = useState(false);
  const [modo, setModo] = useState<'ver' | 'organizar' | 'pdf'>('ver');
  const [rascunho, setRascunho] = useState<OrdemResumo>({ secoes: [], cards: [] });
  const [salvando, setSalvando] = useState(false);
  const [mensagem, setMensagem] = useState<{ tipo: 'sucesso' | 'erro'; texto: string } | null>(null);
  const [escolhidos, setEscolhidos] = useState<Set<string>>(new Set());
  const [gerandoPdf, setGerandoPdf] = useState(false);

  const souAdmin = ctx.sessao.perfil === PERFIL_ADMIN;
  const lugares = ctx.evento?.lugares_van ?? 14;
  const ordemSalva = useMemo(() => lerOrdemResumo(ctx.publico?.aparencia.resumo_ordem), [ctx.publico]);

  const dados = useMemo(() => {
    if (!lista) return null;
    const vivas = ativas(lista);
    const base = soConfirmadas ? lista.filter((i) => i.status === 'Confirmada') : vivas;
    const naVan = base.filter((i) => i.tipo_ida === TIPOS_IDA.van);
    const vanIda: GrupoVan[] = [...new Set(naVan.map((i) => i.horario_van_ida))].sort().map((h) => {
      const doHorario = naVan.filter((i) => i.horario_van_ida === h);
      return { titulo: h ? `Sexta às ${h}` : 'Horário não informado', total: doHorario.length, linhas: contar(doHorario, nomePonto) };
    });
    const demais = ctx.evento?.demais_localidades ?? DEMAIS_VAZIO;
    // Chegada: quem se inscreveu pelo app + a previsão das demais localidades.
    const porChegada = (Object.entries(CHEGADAS) as [ChaveChegada, string][]).map(([k, c]) => ({
      rotulo: rotuloChegada(c),
      app: base.filter((i) => i.chegada === c).length,
      demais: demais.chegadas[k],
    }));
    return {
      daRegiao: base.length,
      demais,
      pendentes: lista.filter((i) => i.status === 'Pendente').length,
      confirmadas: lista.filter((i) => i.status === 'Confirmada').length,
      canceladas: lista.filter((i) => i.status === 'Cancelada' || i.status === 'Recusada').length,
      porChegada,
      chegadas: porChegada.map((c) => [c.rotulo, c.app + c.demais] as [string, number]),
      naVan: naVan.length,
      vanIda,
      volta: contar(base.filter((i) => i.volta_van === 'Sim'), (i) => i.municipio_desembarque),
      equipes: contar(base, (i) => i.equipe || 'Sem equipe (será encaminhado)'),
      habilidades: contar(
        base.flatMap((i) => i.habilidades.split(',').map((h) => (h.trim() === 'Outras' ? `Outras: ${i.outra_habilidade}` : h.trim()))),
        (h) => h,
      ),
      municipios: contar(base, (i) => i.municipio_igreja),
      // Perguntas extras de opção (escolha, várias opções, sim/não) viram contagens.
      extras: extrasDoPainel(ctx)
        .filter((c) => tipoComOpcoes(c.tipo) || c.tipo === 'sim_nao')
        .map((c) => ({ chave: c.chave, titulo: c.rotulo, linhas: contar(base.flatMap((i) => (i[c.chave] ?? '').split(',').map((v) => v.trim())), (v) => v) })),
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lista, soConfirmadas, ctx.publico, ctx.evento]);

  const regiao = ctx.evento?.regiao || 'Grande Vitória';
  const eventoId = ctx.evento?.id;
  const podeEditarDemais = ctx.pode('menu_eventos') && !!eventoId;

  // Todos os cards, na ordem padrão.
  const cardsPadrao: Card[] = useMemo(() => {
    if (!dados) return [];
    const salvarDemais = podeEditarDemais
      ? async (d: DemaisLocalidades) => {
          await chamar('PUT', '/admin/eventos/demais-localidades', { id: eventoId, demais_localidades: d });
          await ctx.recarregarEventos();
          setMensagem({ tipo: 'sucesso', texto: 'Números das demais localidades salvos.' });
        }
      : undefined;
    const detalheChegada = dados.demais.total || somaChegadas(dados.demais)
      ? Object.fromEntries(dados.porChegada.map((c) => [c.rotulo, `${c.app} ${regiao} · ${c.demais} demais localidades`]))
      : undefined;
    const totalGeral = dados.daRegiao + dados.demais.total;
    const totalVolta = soma(dados.volta);
    const relVanIda: LinhaRelatorio[] = dados.vanIda.length
      ? [
          ...dados.vanIda.flatMap((g) => [
            { rotulo: g.titulo, valor: `${g.total} • ${textoVans(vans(g.total, lugares))}`, grupo: true },
            ...g.linhas.map(([rotulo, valor]) => ({ rotulo, valor })),
          ]),
          { rotulo: 'Total', valor: dados.naVan, total: true },
        ]
      : [{ rotulo: 'Nenhum dado ainda', valor: '' }];
    return [
      {
        id: "numeros", secao: "visao", titulo: "Números do evento", colunas: ["Situação", "Inscrições"], largo: true,
        tela: (
          <Numeros regiao={regiao} daRegiao={dados.daRegiao} demais={dados.demais} pendentes={dados.pendentes}
            confirmadas={dados.confirmadas} canceladas={dados.canceladas} soConfirmadas={soConfirmadas} aoSalvarDemais={salvarDemais} />
        ),
        relatorio: [
          { rotulo: 'Total de inscritos', valor: totalGeral, total: true },
          { rotulo: `Total ${regiao}`, valor: dados.daRegiao },
          { rotulo: 'Total demais localidades', valor: dados.demais.total },
        ],
      },
      {
        id: "chegada", secao: "transporte", titulo: "Horário de chegada", colunas: ["Opção de chegada", "Pessoas"],
        tela: <Barras linhas={dados.chegadas} total detalhe={detalheChegada} />,
        relatorio: detalheChegada
          ? [
              ...dados.porChegada.flatMap((c) => [
                { rotulo: c.rotulo, valor: c.app + c.demais, grupo: true },
                { rotulo: regiao, valor: c.app },
                { rotulo: 'Demais localidades', valor: c.demais },
              ]),
              { rotulo: 'Total', valor: soma(dados.chegadas), total: true },
            ]
          : linhasSimples(dados.chegadas),
      },
      {
        id: "van_ida", secao: "transporte", titulo: "Van na ida", colunas: ["Horário e ponto de embarque", "Pessoas"],
        tela: <Grupos grupos={dados.vanIda} lugares={lugares} />, relatorio: relVanIda,
      },
      {
        id: "van_volta", secao: "transporte", titulo: "Van na volta (onde descem)", colunas: ["Município onde descem", "Pessoas"],
        tela: <Barras linhas={dados.volta} total />,
        relatorio: [...linhasSimples(dados.volta), ...(totalVolta ? [{ rotulo: 'Vans necessárias', valor: vans(totalVolta, lugares), total: true }] : [])],
      },
      { id: "equipes", secao: "pessoas", titulo: "Equipes", colunas: ["Equipe", "Pessoas"], tela: <Barras linhas={dados.equipes} limite={5} total />, relatorio: linhasSimples(dados.equipes) },
      { id: "habilidades", secao: "pessoas", titulo: "Habilidades", colunas: ["Habilidade", "Pessoas"], tela: <Etiquetas linhas={dados.habilidades} />, relatorio: linhasSimples(dados.habilidades, false) },
      { id: "municipios", secao: "pessoas", titulo: "Município da igreja", colunas: ["Município", "Pessoas"], tela: <Barras linhas={dados.municipios} limite={5} total />, relatorio: linhasSimples(dados.municipios) },
      ...dados.extras.map((e) => ({
        id: `extra:${e.chave}`, secao: "extras" as IdSecao, titulo: e.titulo, colunas: ["Resposta", "Pessoas"] as [string, string], tela: <Etiquetas linhas={e.linhas} />, relatorio: linhasSimples(e.linhas, false),
      })),
    ];
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dados, lugares, regiao, eventoId, podeEditarDemais, soConfirmadas]);

  // Selo "N vans de 14" no topo dos cards de van.
  const extraDoCard = (id: string): ReactNode => {
    if (!dados) return null;
    if (id === 'van_ida' && dados.naVan) return <Selo>{textoVans(dados.vanIda.reduce((s, g) => s + vans(g.total, lugares), 0))} de {lugares}</Selo>;
    if (id === 'van_volta' && soma(dados.volta)) return <Selo>{textoVans(vans(soma(dados.volta), lugares))} de {lugares}</Selo>;
    return null;
  };

  const ordem = modo === 'organizar' ? rascunho : ordemSalva;
  const secoes = aplicarOrdem(SECOES, ordem.secoes);
  const cards = aplicarOrdem(cardsPadrao, ordem.cards);
  const cardsDaSecao = (s: IdSecao) => cards.filter((c) => c.secao === s);

  if (erro && !lista) return <Aviso tipo="erro">{erro}</Aviso>;
  if (!dados) return <Carregando />;

  // ------------------------------------------------ ações
  const exportarExcel = () =>
    baixarExcel(`resumo-${ctx.evento?.nome ?? 'evento'}.xlsx`, [
      {
        nome: 'Números',
        cabecalho: ['Item', 'Pessoas'],
        linhas: [
          ['Total de inscritos', dados.daRegiao + dados.demais.total],
          [`Total ${regiao}`, dados.daRegiao],
          ['Total demais localidades', dados.demais.total],
        ],
      },
      {
        nome: 'Chegadas',
        cabecalho: ['Chegada', regiao, 'Demais localidades', 'Total'],
        linhas: dados.porChegada.map((c) => [c.rotulo, c.app, c.demais, c.app + c.demais]),
      },
      {
        nome: 'Van na ida',
        cabecalho: ['Horário', 'Ponto de embarque', 'Pessoas'],
        linhas: dados.vanIda.flatMap((g) => g.linhas.map(([ponto, n]) => [g.titulo, ponto, n])),
      },
      { nome: 'Van na volta', cabecalho: ['Onde descem', 'Pessoas'], linhas: dados.volta },
      { nome: 'Equipes', cabecalho: ['Equipe', 'Pessoas'], linhas: dados.equipes },
      { nome: 'Habilidades', cabecalho: ['Habilidade', 'Pessoas'], linhas: dados.habilidades },
      { nome: 'Município da igreja', cabecalho: ['Município', 'Pessoas'], linhas: dados.municipios },
      ...dados.extras.map((t, n) => ({ nome: `${n + 1} ${t.titulo}`, cabecalho: [t.titulo.slice(0, 60), 'Pessoas'], linhas: t.linhas })),
    ]);

  function abrirOrganizar() {
    setMensagem(null);
    setRascunho({ secoes: secoes.map((s) => s.id), cards: cards.map((c) => c.id) });
    setModo('organizar');
  }

  function mover(lista: 'secoes' | 'cards', id: string, passo: -1 | 1) {
    setRascunho((r) => {
      const atual = lista === 'secoes' ? secoes.map((s) => s.id) : cards.map((c) => c.id);
      const i = atual.indexOf(id);
      let j = i + passo;
      // Card só troca de lugar com outro card da mesma seção.
      if (lista === 'cards') {
        const secao = cards[i].secao;
        while (j >= 0 && j < atual.length && cards[j].secao !== secao) j += passo;
      }
      if (i < 0 || j < 0 || j >= atual.length) return r;
      const nova = [...atual];
      [nova[i], nova[j]] = [nova[j], nova[i]];
      return { ...r, [lista]: nova };
    });
  }

  async function salvarOrdem(nova: OrdemResumo) {
    setSalvando(true);
    setMensagem(null);
    try {
      await chamar('PUT', '/admin/resumo-ordem', { ordem: nova });
      await ctx.aoMudarPublico();
      setModo('ver');
      setMensagem({ tipo: 'sucesso', texto: 'Ordem do Resumo salva. Todos os usuários do painel veem esta ordem.' });
    } catch (e) {
      setMensagem({ tipo: 'erro', texto: mensagemDe(e) });
    } finally {
      setSalvando(false);
    }
  }

  function abrirPdf() {
    setMensagem(null);
    setEscolhidos(new Set(cards.map((c) => c.id)));
    setModo('pdf');
  }

  const marcar = (id: string) =>
    setEscolhidos((s) => {
      const n = new Set(s);
      if (n.has(id)) n.delete(id);
      else n.add(id);
      return n;
    });

  async function gerarPdf() {
    if (!escolhidos.size || !dados) return;
    setGerandoPdf(true);
    setMensagem(null);
    try {
      const { gerarRelatorioPdf, linhasDeContagem } = await import('./relatorioPdf');
      const aparencia = ctx.publico?.aparencia;
      const corPrimaria = aparencia?.cor_primaria ?? '#003366';
      const secundaria = aparencia?.cor_secundaria ?? '';
      const nomeSecao = Object.fromEntries(SECOES.map((s) => [s.id, s.titulo]));
      // Seções e cards na ordem da tela; só os escolhidos.
      const blocos = secoes.flatMap((s) =>
        cardsDaSecao(s.id)
          .filter((c) => escolhidos.has(c.id))
          .map((c) => ({ secao: nomeSecao[c.secao], titulo: c.titulo, colunas: c.colunas, linhas: linhasDeContagem(c.relatorio), numerica: true })),
      );
      const agora = new Date();
      const carimbo = `${agora.getFullYear()}${String(agora.getMonth() + 1).padStart(2, '0')}${String(agora.getDate()).padStart(2, '0')}-${String(agora.getHours()).padStart(2, '0')}${String(agora.getMinutes()).padStart(2, '0')}`;
      const nomeArquivo = (ctx.evento?.nome ?? 'evento').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/gi, '-').toLowerCase();
      await gerarRelatorioPdf({
        titulo: 'Relatório do evento',
        app: aparencia?.nome_app ?? 'Mutirão',
        evento: ctx.evento?.nome ?? 'Evento',
        detalhes: ctx.evento ? `${dataISOparaBR(ctx.evento.data)} · ${ctx.evento.local}` : '',
        contagem: soConfirmadas ? 'só inscrições confirmadas' : 'inscrições ativas (pendentes e confirmadas)',
        autor: ctx.sessao.nome,
        corPrimaria,
        // Linha de destaque: a cor secundária do app ou, se for igual à principal, dourado.
        corDestaque: secundaria && secundaria.toLowerCase() !== corPrimaria.toLowerCase() ? secundaria : '#E3B95B',
        logo: aparencia?.logo ?? '',
        numeros: escolhidos.has('numeros')
          ? [
              { rotulo: 'Total de inscritos', valor: dados.daRegiao + dados.demais.total, tom: 'texto' },
              { rotulo: `Total ${regiao}`, valor: dados.daRegiao, tom: 'sucesso' },
              { rotulo: 'Total demais localidades', valor: dados.demais.total, tom: 'aviso' },
            ]
          : [],
        // Os números já aparecem nas caixas do topo: a tabela deles não se repete.
        blocos: blocos.filter((b) => b.titulo !== 'Números do evento'),
        arquivo: `resumo-${nomeArquivo}-${carimbo}.pdf`,
      });
      setModo('ver');
      setMensagem({ tipo: 'sucesso', texto: 'Relatório em PDF baixado.' });
    } catch (e) {
      console.error(e);
      setMensagem({ tipo: 'erro', texto: 'Não foi possível gerar o PDF. Tente de novo.' });
    } finally {
      setGerandoPdf(false);
    }
  }

  // ------------------------------------------------ telas de organizar e de escolher o PDF
  const BotaoSeta = ({ rotulo, onClick, children }: { rotulo: string; onClick: () => void; children: ReactNode }) => (
    <button type="button" aria-label={rotulo} onClick={onClick}
      className="flex size-11 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-700 hover:bg-slate-50">
      {children}
    </button>
  );

  const painelOrganizar = (
    <Cartao className="space-y-4 !rounded-2xl !bg-white">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold">Organizar o Resumo</h2>
          <p className="text-sm text-slate-600">Use as setas para mudar a ordem das seções e dos cards. A ordem vale para todos os usuários do painel.</p>
        </div>
        <Botao variante="fantasma" aria-label="Fechar" onClick={() => setModo('ver')}><X className="size-5" aria-hidden /></Botao>
      </div>
      <ol className="space-y-3">
        {secoes.map((s, si) => {
          const lista = cardsDaSecao(s.id);
          return (
            <li key={s.id} className="rounded-2xl border border-slate-200 bg-slate-50 p-3">
              <div className="flex items-center gap-2">
                <s.icone className="size-5 text-primaria" aria-hidden />
                <span className="flex-1 font-bold">{s.titulo}</span>
                {si > 0 && <BotaoSeta rotulo={`Subir seção ${s.titulo}`} onClick={() => mover('secoes', s.id, -1)}><ArrowUp className="size-4" aria-hidden /></BotaoSeta>}
                {si < secoes.length - 1 && <BotaoSeta rotulo={`Descer seção ${s.titulo}`} onClick={() => mover('secoes', s.id, 1)}><ArrowDown className="size-4" aria-hidden /></BotaoSeta>}
              </div>
              {lista.length > 0 && (
                <ul className="mt-2 space-y-1.5 pl-2">
                  {lista.map((c, ci) => (
                    <li key={c.id} className="flex items-center gap-2 rounded-xl bg-white px-3 py-1.5">
                      <span className="flex-1 text-slate-700">{c.titulo}</span>
                      {ci > 0 && <BotaoSeta rotulo={`Subir ${c.titulo}`} onClick={() => mover('cards', c.id, -1)}><ArrowUp className="size-4" aria-hidden /></BotaoSeta>}
                      {ci < lista.length - 1 && <BotaoSeta rotulo={`Descer ${c.titulo}`} onClick={() => mover('cards', c.id, 1)}><ArrowDown className="size-4" aria-hidden /></BotaoSeta>}
                    </li>
                  ))}
                </ul>
              )}
            </li>
          );
        })}
      </ol>
      {mensagem?.tipo === 'erro' && <Aviso tipo="erro">{mensagem.texto}</Aviso>}
      <div className="flex flex-col gap-2 sm:flex-row">
        <Botao onClick={() => salvarOrdem(rascunho)} carregando={salvando}><Save className="size-4" aria-hidden /> Salvar ordem</Botao>
        <Botao variante="secundario" onClick={() => salvarOrdem({ secoes: [], cards: [] })} disabled={salvando}>
          <RotateCcw className="size-4" aria-hidden /> Voltar à ordem padrão
        </Botao>
        <Botao variante="fantasma" onClick={() => setModo('ver')}>Cancelar</Botao>
      </div>
    </Cartao>
  );

  const painelPdf = (
    <Cartao className="space-y-4 !rounded-2xl !bg-white">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold">Relatório em PDF</h2>
          <p className="text-sm text-slate-600">Escolha os cards que vão para o relatório. O arquivo PDF é baixado direto, na ordem da tela.</p>
        </div>
        <Botao variante="fantasma" aria-label="Fechar" onClick={() => setModo('ver')}><X className="size-5" aria-hidden /></Botao>
      </div>
      <div className="flex flex-wrap gap-2">
        <Botao variante="secundario" onClick={() => setEscolhidos(new Set(cards.map((c) => c.id)))}>Marcar todos</Botao>
        <Botao variante="secundario" onClick={() => setEscolhidos(new Set())}>Desmarcar todos</Botao>
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        {secoes.map((s) => {
          const lista = cardsDaSecao(s.id);
          if (!lista.length) return null;
          return (
            <fieldset key={s.id} className="rounded-2xl border border-slate-200 p-3">
              <legend className="px-1 font-bold">{s.titulo}</legend>
              {lista.map((c) => (
                <label key={c.id} className="flex min-h-11 cursor-pointer items-center gap-3 rounded-xl px-2 hover:bg-slate-50">
                  <input type="checkbox" className="size-5 accent-[var(--cor-primaria)]" checked={escolhidos.has(c.id)} onChange={() => marcar(c.id)} />
                  {c.titulo}
                </label>
              ))}
            </fieldset>
          );
        })}
      </div>
      {escolhidos.size === 0 && <p className="text-sm font-semibold text-red-700">Marque pelo menos um card.</p>}
      {mensagem?.tipo === 'erro' && <Aviso tipo="erro">{mensagem.texto}</Aviso>}
      <div className="flex flex-col gap-2 sm:flex-row">
        <Botao onClick={gerarPdf} carregando={gerandoPdf} disabled={!escolhidos.size}>
          <FileText className="size-4" aria-hidden /> Gerar PDF ({escolhidos.size})
        </Botao>
        <Botao variante="fantasma" onClick={() => setModo('ver')}>Cancelar</Botao>
      </div>
    </Cartao>
  );

  // ------------------------------------------------ tela principal
  return (
    <div className="space-y-4">
      {erro && <Aviso tipo="alerta">{erro} Mostrando os últimos dados carregados.</Aviso>}

      <div className="flex flex-wrap items-center gap-2">
        <div className="flex overflow-hidden rounded-xl border border-slate-200 bg-white" role="group" aria-label="O que contar">
          {[
            { v: false, rotulo: 'Ativas' },
            { v: true, rotulo: 'Só confirmadas' },
          ].map((o) => (
            <button key={o.rotulo} type="button" aria-pressed={soConfirmadas === o.v} onClick={() => setSoConfirmadas(o.v)}
              className={cx('min-h-11 px-4 font-semibold', soConfirmadas === o.v ? 'bg-primaria text-white' : 'text-slate-600 hover:bg-slate-50')}>
              {o.rotulo}
            </button>
          ))}
        </div>
        {atualizadoEm && <span className="text-sm text-slate-500">Atualizado às {horaCurta(atualizadoEm)}</span>}
        <span className="flex-1" />
        <Botao variante="secundario" onClick={carregar} carregando={carregando}>
          <RefreshCw className="size-4" aria-hidden /> Atualizar
        </Botao>
        {ctx.pode('exportar') && (
          <>
            <Botao variante="secundario" onClick={exportarExcel}><Download className="size-4" aria-hidden /> Excel</Botao>
            <Botao variante="secundario" onClick={abrirPdf}><FileText className="size-4" aria-hidden /> Relatório PDF</Botao>
          </>
        )}
        {souAdmin && (
          <Botao variante="secundario" onClick={abrirOrganizar}><ArrowUpDown className="size-4" aria-hidden /> Organizar</Botao>
        )}
      </div>

      {mensagem?.tipo === 'sucesso' && <Aviso tipo="sucesso">{mensagem.texto}</Aviso>}
      {modo === 'organizar' && painelOrganizar}
      {modo === 'pdf' && painelPdf}

      {secoes.map((s) => {
        const lista = cardsDaSecao(s.id);
        if (!lista.length) return null;
        return (
          <section key={s.id} className="space-y-3 pt-2" aria-labelledby={`secao-${s.id}`}>
            <h2 id={`secao-${s.id}`} className="flex items-center gap-2 text-sm font-bold uppercase tracking-wider text-slate-500">
              <s.icone className="size-5" aria-hidden /> {s.titulo}
            </h2>
            <div className={cx('grid gap-4', s.id === 'transporte' ? 'lg:grid-cols-2 2xl:grid-cols-3' : 'lg:grid-cols-2')}>
              {lista.map((c) => (
                <div key={c.id} className={cx(c.largo && 'lg:col-span-2 2xl:col-span-3')}>
                  <CaixaCard titulo={c.titulo} extra={extraDoCard(c.id)}>{c.tela}</CaixaCard>
                </div>
              ))}
            </div>
          </section>
        );
      })}

      <p className="text-sm text-slate-500">Quem vai de van entra no horário de chegada da van escolhida. Vans calculadas com {lugares} lugares cada. Os números das demais localidades são os informados pela organização e entram nos totais mesmo com o filtro "Só confirmadas".</p>    </div>
  );
}
