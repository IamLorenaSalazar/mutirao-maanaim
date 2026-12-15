import { useCallback, useEffect, useRef, useState } from 'react';
import { CircleCheck, Clock3, Globe, MonitorSmartphone, MousePointerClick, TriangleAlert, Users } from 'lucide-react';
import type { ResumoVisitas } from '../../shared/visitas';
import { chamar, mensagemDe } from '../api';
import { Aviso, Carregando, Cartao, cx, Entrada } from '../components/ui';
import type { ContextoPainel } from './Painel';

const NOMES_ORIGEM: Record<string, string> = {
  whatsapp: 'WhatsApp', instagram: 'Instagram', facebook: 'Facebook', google: 'Google', direto: 'Link direto ou digitado', outro: 'Outros sites',
};
const NOMES_DISPOSITIVO: Record<string, string> = { celular: 'Celular', tablet: 'Tablet', computador: 'Computador' };

const hojeBR = () =>
  new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());

export default function Visitas({ ctx }: { ctx: ContextoPainel }) {
  void ctx;
  const [dia, setDia] = useState(hojeBR);
  const [dados, setDados] = useState<ResumoVisitas | null>(null);
  const [erro, setErro] = useState('');
  const pedido = useRef(0);
  const aoVivo = dia === hojeBR();

  const carregar = useCallback(async () => {
    const meu = ++pedido.current;
    try {
      const r = await chamar<ResumoVisitas>('GET', `/admin/visitas?dia=${dia}`);
      if (meu === pedido.current) {
        setDados(r);
        setErro('');
      }
    } catch (e) {
      if (meu === pedido.current) setErro(mensagemDe(e));
    }
  }, [dia]);

  useEffect(() => {
    setDados(null);
    carregar();
    if (!aoVivo) return;
    const t = setInterval(() => document.visibilityState === 'visible' && carregar(), 5000);
    return () => clearInterval(t);
  }, [carregar, aoVivo]);

  if (erro && !dados) return <Aviso tipo="erro">{erro}</Aviso>;
  if (!dados) return <Carregando />;

  const t = dados.dia_total;
  const pct = (n: number, de: number) => (de ? Math.round((n / de) * 100) : 0);
  const funil: [string, number][] = [
    ['Abriram o link', t.visitantes],
    ['Digitaram o CPF', t.chegaramCpf],
    ['Começaram o formulário', t.comecaramFormulario],
    ['Chegaram em “Conferir”', t.chegaramConferir],
    ['Enviaram a inscrição', t.enviaram],
  ];
  const maxMin = Math.max(1, ...dados.porMinuto.map((m) => m.visitas + m.envios));
  const maxHora = Math.max(1, ...dados.porHora.map((h) => h.visitas));

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center gap-3">
        {aoVivo ? (
          <span className="inline-flex items-center gap-2 rounded-full bg-emerald-100 px-3 py-1.5 text-sm font-bold text-emerald-900">
            <span className="relative flex size-2.5" aria-hidden>
              <span className="absolute inline-flex size-full animate-ping rounded-full bg-emerald-400 opacity-70" />
              <span className="relative inline-flex size-2.5 rounded-full bg-emerald-500" />
            </span>
            Ao vivo • atualiza a cada 5 s
          </span>
        ) : (
          <span className="rounded-full bg-slate-200 px-3 py-1.5 text-sm font-bold text-slate-700">Dia anterior</span>
        )}
        <label className="ml-auto flex items-center gap-2 text-sm font-semibold text-slate-600">
          Dia
          <Entrada type="date" value={dia} max={hojeBR()} onChange={(e) => e.target.value && setDia(e.target.value)} className="!min-h-10 !w-auto !py-1.5 !text-base" />
        </label>
        {erro && <span className="text-sm text-amber-700">Sem atualizar agora: {erro}</span>}
      </div>

      {/* Números principais */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Numero rotulo={aoVivo ? 'No site agora' : 'Visitantes no dia'} valor={aoVivo ? dados.agora.online : t.visitantes} icone={aoVivo ? MousePointerClick : Users} tom="azul" destaque={aoVivo} />
        <Numero rotulo="Visitantes no dia" valor={t.visitantes} icone={Users} tom="cinza" />
        <Numero rotulo="Inscrições enviadas" valor={t.envios} icone={CircleCheck} tom="verde" extra={`${pct(t.enviaram, t.visitantes)}% de quem abriu`} />
        <Numero rotulo="Esperas na fila / erros" valor={t.esperas} icone={t.erros ? TriangleAlert : Clock3} tom={t.erros ? 'vermelho' : 'ambar'} extra={`${t.erros} erro(s) de envio`} />
      </div>

      <div className="grid gap-4 xl:grid-cols-2">
        {/* Agora no site */}
        {aoVivo && (
          <Cartao className="space-y-3">
            <h2 className="text-lg font-bold">Agora no site, por tela</h2>
            {dados.agora.porTela.length === 0 ? (
              <p className="text-slate-500">Ninguém com a página aberta neste momento.</p>
            ) : (
              <Barras linhas={dados.agora.porTela} cor="bg-primaria" />
            )}
            {dados.agora.porDispositivo.length > 0 && (
              <p className="text-sm text-slate-500">
                {dados.agora.porDispositivo.map(([d, n]) => `${NOMES_DISPOSITIVO[d] ?? d}: ${n}`).join(' • ')}
              </p>
            )}
          </Cartao>
        )}

        {/* Funil */}
        <Cartao className="space-y-3">
          <h2 className="text-lg font-bold">Caminho das pessoas no dia</h2>
          <div className="space-y-2.5">
            {funil.map(([rotulo, n], i) => (
              <div key={rotulo}>
                <div className="flex items-baseline justify-between gap-2 text-sm">
                  <span className="font-medium text-slate-700">{rotulo}</span>
                  <span className="font-destaque font-bold tabular-nums text-slate-900">
                    {n} <span className="text-xs font-medium text-slate-400">{i > 0 ? `${pct(n, t.visitantes)}%` : ''}</span>
                  </span>
                </div>
                <div className="mt-1 h-3 overflow-hidden rounded-full bg-slate-100">
                  <div className={cx('h-full rounded-full', i === funil.length - 1 ? 'bg-emerald-500' : 'bg-primaria/80')} style={{ width: `${pct(n, t.visitantes)}%` }} />
                </div>
              </div>
            ))}
          </div>
        </Cartao>
      </div>

      {/* Últimos 60 minutos */}
      <Cartao className="space-y-3">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="text-lg font-bold">{aoVivo ? 'Últimos 60 minutos' : 'Últimos 60 minutos do dia'}</h2>
          <p className="flex items-center gap-3 text-xs text-slate-500">
            <span className="inline-flex items-center gap-1"><span className="size-2.5 rounded-sm bg-primaria/70" /> novas visitas</span>
            <span className="inline-flex items-center gap-1"><span className="size-2.5 rounded-sm bg-emerald-500" /> inscrições</span>
          </p>
        </div>
        <div className="flex h-36 items-end gap-[2px]" role="img" aria-label="Visitas e inscrições por minuto">
          {dados.porMinuto.map((m) => (
            <div key={m.minuto} className="group relative flex h-full min-w-0 flex-1 flex-col justify-end" title={`${m.minuto}: ${m.visitas} visita(s), ${m.envios} inscrição(ões)`}>
              <div className="w-full rounded-t-sm bg-emerald-500" style={{ height: `${(m.envios / maxMin) * 100}%` }} />
              <div className="w-full bg-primaria/70" style={{ height: `${(m.visitas / maxMin) * 100}%` }} />
            </div>
          ))}
        </div>
        <div className="flex justify-between text-xs text-slate-400">
          <span>{dados.porMinuto[0]?.minuto}</span>
          <span>{dados.porMinuto[30]?.minuto}</span>
          <span>{dados.porMinuto[59]?.minuto}</span>
        </div>
      </Cartao>

      <div className="grid gap-4 xl:grid-cols-3">
        <Cartao className="space-y-3">
          <h2 className="flex items-center gap-2 text-lg font-bold"><Globe className="size-5 text-primaria" aria-hidden /> De onde vieram</h2>
          {dados.origens.length ? <Barras linhas={dados.origens.map(([o, n]) => [NOMES_ORIGEM[o] ?? o, n])} cor="bg-secundaria/80" /> : <p className="text-slate-500">Sem visitas ainda.</p>}
          <p className="text-xs text-slate-400">Dica: divulgue o link com <code>?origem=whatsapp</code> no fim para separar bem as origens.</p>
        </Cartao>
        <Cartao className="space-y-3">
          <h2 className="flex items-center gap-2 text-lg font-bold"><MonitorSmartphone className="size-5 text-primaria" aria-hidden /> Aparelhos</h2>
          {dados.dispositivos.length ? <Barras linhas={dados.dispositivos.map(([d, n]) => [NOMES_DISPOSITIVO[d] ?? d, n])} cor="bg-primaria/70" /> : <p className="text-slate-500">Sem visitas ainda.</p>}
        </Cartao>
        <Cartao className="space-y-3">
          <h2 className="text-lg font-bold">Onde desistiram</h2>
          <p className="text-xs text-slate-500">Pessoas que começaram mas não enviaram e saíram há mais de 5 minutos, pela tela mais adiante a que chegaram.</p>
          {dados.desistencias.length ? <Barras linhas={dados.desistencias} cor="bg-amber-500" /> : <p className="text-slate-500">Nenhuma desistência registrada.</p>}
        </Cartao>
      </div>

      {dados.porHora.length > 0 && (
        <Cartao className="space-y-3">
          <h2 className="text-lg font-bold">Visitas por hora no dia</h2>
          <div className="flex h-28 items-end gap-1.5">
            {dados.porHora.map((h) => (
              <div key={h.hora} className="flex min-w-0 flex-1 flex-col items-center gap-1" title={`${h.hora}: ${h.visitas} visita(s), ${h.envios} inscrição(ões)`}>
                <span className="text-[0.65rem] font-semibold text-slate-500 tabular-nums">{h.visitas}</span>
                <div className="w-full rounded-t bg-primaria/70" style={{ height: `${(h.visitas / maxHora) * 80}px` }} />
                <span className="text-[0.65rem] text-slate-400">{h.hora}</span>
              </div>
            ))}
          </div>
        </Cartao>
      )}

      <p className="text-xs text-slate-400">
        Visitas anônimas: o app não guarda CPF, nome nem IP. Cada aba do navegador conta como um visitante. “No site agora” considera quem deu sinal no último minuto.
      </p>
    </div>
  );
}

const TONS = {
  azul: 'bg-primaria/10 text-primaria',
  verde: 'bg-emerald-100 text-emerald-700',
  ambar: 'bg-amber-100 text-amber-700',
  vermelho: 'bg-red-100 text-red-700',
  cinza: 'bg-slate-100 text-slate-500',
} as const;

function Numero({ rotulo, valor, icone: Icone, tom, extra, destaque }: { rotulo: string; valor: number; icone: typeof Users; tom: keyof typeof TONS; extra?: string; destaque?: boolean }) {
  return (
    <div className={cx('flex items-start gap-4 rounded-2xl border bg-white p-4 shadow-sm sm:p-5', destaque ? 'border-primaria/30 ring-2 ring-primaria/10' : 'border-slate-200/80')}>
      <span className={cx('flex size-11 shrink-0 items-center justify-center rounded-xl', TONS[tom])}><Icone className="size-5" aria-hidden /></span>
      <div className="min-w-0">
        <p className="truncate text-sm font-medium text-slate-500">{rotulo}</p>
        <p className="font-destaque text-3xl font-extrabold tracking-tight text-slate-900 tabular-nums">{valor}</p>
        {extra && <p className="text-xs font-medium text-slate-400">{extra}</p>}
      </div>
    </div>
  );
}

function Barras({ linhas, cor }: { linhas: [string, number][]; cor: string }) {
  const max = Math.max(1, ...linhas.map(([, n]) => n));
  return (
    <div className="space-y-2">
      {linhas.map(([rotulo, n]) => (
        <div key={rotulo}>
          <div className="flex items-baseline justify-between gap-2 text-sm">
            <span className="truncate text-slate-700">{rotulo}</span>
            <span className="font-bold tabular-nums">{n}</span>
          </div>
          <div className="mt-1 h-2 overflow-hidden rounded-full bg-slate-100">
            <div className={cx('h-full rounded-full', cor)} style={{ width: `${(n / max) * 100}%` }} />
          </div>
        </div>
      ))}
    </div>
  );
}
