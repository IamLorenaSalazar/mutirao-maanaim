import { Component, type ReactNode, type InputHTMLAttributes, type SelectHTMLAttributes, type TextareaHTMLAttributes, useId } from 'react';
import { AlertTriangle, Check, CheckCircle2, Info, Loader2, RefreshCw, XCircle } from 'lucide-react';

export const cx = (...c: (string | false | null | undefined)[]) => c.filter(Boolean).join(' ');

type VarianteBotao = 'primario' | 'secundario' | 'perigo' | 'fantasma' | 'sucesso';

export function Botao({
  variante = 'primario', carregando, grande, children, className, disabled, ...props
}: { variante?: VarianteBotao; carregando?: boolean; grande?: boolean } & React.ButtonHTMLAttributes<HTMLButtonElement>) {
  const estilos: Record<VarianteBotao, string> = {
    primario: 'bg-primaria text-white shadow-md shadow-primaria/20 hover:brightness-110',
    secundario: 'bg-white text-primaria border-2 border-primaria/25 hover:bg-primaria/5',
    perigo: 'bg-white text-red-700 border-2 border-red-200 hover:bg-red-50',
    fantasma: 'text-primaria hover:bg-primaria/5',
    sucesso: 'bg-[#1f9d55] text-white hover:brightness-110',
  };
  return (
    <button
      type="button"
      disabled={disabled || carregando}
      className={cx(
        'inline-flex items-center justify-center gap-2 rounded-2xl font-semibold transition active:scale-[0.98] disabled:opacity-60 disabled:active:scale-100',
        grande ? 'min-h-14 px-6 text-lg w-full' : 'min-h-11 px-4',
        estilos[variante],
        className,
      )}
      {...props}
    >
      {carregando && <Loader2 className="size-5 animate-spin" aria-hidden />}
      {children}
    </button>
  );
}

export function Campo({ rotulo, erro, ajuda, children, id }: { rotulo: ReactNode; erro?: string; ajuda?: ReactNode; children: ReactNode; id?: string }) {
  return (
    <div className="space-y-1.5" data-campo-erro={erro ? 'sim' : undefined}>
      <label htmlFor={id} className="block font-semibold text-slate-800">
        {rotulo}
      </label>
      {ajuda && <p className="text-sm text-slate-500">{ajuda}</p>}
      {children}
      {erro && (
        <p role="alert" className="flex items-start gap-1.5 text-[0.95rem] font-medium text-red-700">
          <AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden />
          {erro}
        </p>
      )}
    </div>
  );
}

const baseEntrada =
  'w-full min-h-13 rounded-2xl border-2 bg-white px-4 py-3 text-lg text-slate-900 placeholder:text-slate-400 transition focus:border-primaria focus:outline-none focus:ring-4 focus:ring-primaria/15 disabled:bg-slate-100 disabled:text-slate-500';

export function Entrada({ erro, className, ...props }: { erro?: boolean } & InputHTMLAttributes<HTMLInputElement>) {
  return <input className={cx(baseEntrada, erro ? 'border-red-400' : 'border-slate-200', className)} {...props} />;
}

export function Selecao({ erro, className, children, ...props }: { erro?: boolean } & SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <select className={cx(baseEntrada, 'appearance-auto', erro ? 'border-red-400' : 'border-slate-200', className)} {...props}>
      {children}
    </select>
  );
}

export function AreaTexto({ erro, className, ...props }: { erro?: boolean } & TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return <textarea className={cx(baseEntrada, 'min-h-28 text-base', erro ? 'border-red-400' : 'border-slate-200', className)} {...props} />;
}

/** Opções em cartões grandes, fáceis de tocar. */
export function Escolha<T extends string>({
  opcoes, valor, aoMudar, multipla, erro, colunas = 1,
}: {
  opcoes: { valor: T; rotulo: ReactNode; detalhe?: ReactNode; icone?: ReactNode }[];
  valor: T | T[];
  aoMudar: (v: T) => void;
  multipla?: boolean;
  erro?: boolean;
  colunas?: 1 | 2;
}) {
  const marcado = (v: T) => (Array.isArray(valor) ? valor.includes(v) : valor === v);
  return (
    <div role={multipla ? 'group' : 'radiogroup'} className={cx('grid gap-3', colunas === 2 && 'sm:grid-cols-2')}>
      {opcoes.map((o) => {
        const ativo = marcado(o.valor);
        return (
          <button
            key={o.valor}
            type="button"
            role={multipla ? 'checkbox' : 'radio'}
            aria-checked={ativo}
            onClick={() => aoMudar(o.valor)}
            className={cx(
              'flex min-h-16 w-full items-center gap-3 rounded-2xl border-2 px-4 py-3 text-left transition active:scale-[0.99]',
              ativo ? 'border-primaria bg-primaria/8 text-primaria shadow-sm' : erro ? 'border-red-300 bg-white' : 'border-slate-200 bg-white hover:border-slate-300',
            )}
          >
            {o.icone && <span className="shrink-0" aria-hidden>{o.icone}</span>}
            <span className="flex-1">
              <span className="block text-[1.05rem] font-semibold leading-snug">{o.rotulo}</span>
              {o.detalhe && <span className="mt-0.5 block text-sm font-normal text-slate-500">{o.detalhe}</span>}
            </span>
            <span
              className={cx(
                'flex size-7 shrink-0 items-center justify-center border-2',
                multipla ? 'rounded-lg' : 'rounded-full',
                ativo ? 'border-primaria bg-primaria text-white' : 'border-slate-300',
              )}
              aria-hidden
            >
              {ativo && <Check className="size-4" strokeWidth={3} />}
            </span>
          </button>
        );
      })}
    </div>
  );
}

export function Aviso({ tipo = 'info', titulo, children }: { tipo?: 'info' | 'alerta' | 'sucesso' | 'erro'; titulo?: ReactNode; children?: ReactNode }) {
  const estilos = {
    info: ['bg-blue-50 border-blue-200 text-blue-950', <Info key="i" className="size-5 text-blue-700" />],
    alerta: ['bg-amber-50 border-amber-200 text-amber-950', <AlertTriangle key="a" className="size-5 text-amber-700" />],
    sucesso: ['bg-emerald-50 border-emerald-200 text-emerald-950', <CheckCircle2 key="s" className="size-5 text-emerald-700" />],
    erro: ['bg-red-50 border-red-200 text-red-950', <XCircle key="e" className="size-5 text-red-700" />],
  } as const;
  const [cls, icone] = estilos[tipo];
  return (
    <div className={cx('flex gap-3 rounded-2xl border p-4', cls)} role={tipo === 'erro' ? 'alert' : undefined}>
      <span className="mt-0.5 shrink-0" aria-hidden>{icone}</span>
      <div className="min-w-0 flex-1 space-y-1">
        {titulo && <p className="font-semibold">{titulo}</p>}
        {children && <div className="whitespace-pre-line leading-relaxed">{children}</div>}
      </div>
    </div>
  );
}

export function Cartao({ children, className, id }: { children: ReactNode; className?: string; id?: string }) {
  return <div id={id} className={cx('vidro rounded-3xl border border-white/60 p-5 shadow-lg shadow-slate-900/5 sm:p-7', className)}>{children}</div>;
}

/** Tela vazia com ícone, explicação e um botão de ação. */
export function Vazio({ icone: Icone, titulo, texto, acao }: { icone: typeof Info; titulo: ReactNode; texto?: ReactNode; acao?: ReactNode }) {
  return (
    <div className="mx-auto flex max-w-lg flex-col items-center gap-4 rounded-3xl border border-dashed border-slate-300 bg-white/70 px-6 py-12 text-center">
      <span className="relative flex size-20 items-center justify-center">
        <span className="absolute inset-0 rounded-full bg-primaria/10" aria-hidden />
        <span className="absolute inset-3 rounded-full bg-primaria/10" aria-hidden />
        <Icone className="relative size-8 text-primaria" aria-hidden />
      </span>
      <h2 className="text-xl font-bold text-slate-900">{titulo}</h2>
      {texto && <p className="max-w-sm leading-relaxed text-slate-600">{texto}</p>}
      {acao}
    </div>
  );
}

export function Carregando({ texto = 'Carregando…' }: { texto?: string }) {
  return (
    <div className="flex flex-col items-center justify-center gap-3 py-16 text-slate-600" role="status">
      <Loader2 className="size-9 animate-spin text-primaria" aria-hidden />
      <p className="text-lg">{texto}</p>
    </div>
  );
}

export function TelaErro({ mensagem, aoTentar }: { mensagem: string; aoTentar: () => void }) {
  return (
    <div className="mx-auto max-w-md space-y-5 px-4 py-16 text-center">
      <XCircle className="mx-auto size-12 text-red-600" aria-hidden />
      <p className="text-lg text-slate-700">{mensagem}</p>
      <Botao grande onClick={aoTentar}>
        <RefreshCw className="size-5" aria-hidden /> Tentar de novo
      </Botao>
    </div>
  );
}

export function Selo({ status }: { status: string }) {
  const cores: Record<string, string> = {
    Pendente: 'bg-amber-100 text-amber-900',
    Confirmada: 'bg-emerald-100 text-emerald-900',
    Recusada: 'bg-red-100 text-red-900',
    Cancelada: 'bg-slate-200 text-slate-700',
  };
  return <span className={cx('inline-block rounded-full px-3 py-1 text-sm font-bold', cores[status] ?? 'bg-slate-100 text-slate-700')}>{status}</span>;
}

export function useIdCampo() {
  return useId();
}

/** Evita tela branca: se algo quebrar, mostra uma mensagem e um botão para recarregar. */
export class ProtecaoErros extends Component<{ children: ReactNode }, { erro: boolean }> {
  state = { erro: false };
  static getDerivedStateFromError() {
    return { erro: true };
  }
  componentDidCatch(e: unknown) {
    console.error(e);
  }
  render() {
    if (this.state.erro) {
      return (
        <div className="mx-auto max-w-md space-y-5 px-4 py-20 text-center">
          <AlertTriangle className="mx-auto size-12 text-amber-600" aria-hidden />
          <p className="text-lg text-slate-700">Algo deu errado nesta tela. O que você já preencheu continua salvo neste aparelho.</p>
          <Botao grande onClick={() => window.location.reload()}>
            <RefreshCw className="size-5" aria-hidden /> Recarregar a página
          </Botao>
        </div>
      );
    }
    return this.props.children;
  }
}

/** Rola até o primeiro campo com erro. */
export function irParaPrimeiroErro() {
  requestAnimationFrame(() => {
    const el = document.querySelector('[data-campo-erro="sim"]');
    el?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    (el?.querySelector('input,select,textarea,button') as HTMLElement | null)?.focus({ preventScroll: true });
  });
}
