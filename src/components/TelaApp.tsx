import type { ReactNode } from 'react';
import { ArrowLeft } from 'lucide-react';
import type { Aparencia } from '../../shared/tipos';
import { Logo } from './Moldura';
import { classeFundoCapa, ElementoDecorativo } from './ElementoDecorativo';

/**
 * Tela no estilo de aplicativo de celular:
 * barra superior fixa (ou capa colorida na tela inicial), conteúdo em tela cheia
 * e barra de ações presa embaixo, perto do polegar.
 * No computador, aparece como um celular centralizado.
 */
export function TelaApp({
  aparencia, titulo, aoVoltar, direita, progresso, capa, acoes, children, chave, faixa = true,
}: {
  /** Mostra a faixa de madeira na capa. */
  faixa?: boolean;
  aparencia: Aparencia;
  titulo?: string;
  aoVoltar?: () => void;
  direita?: ReactNode;
  /** De 0 a 1. Mostra a barrinha de progresso sob o título. */
  progresso?: number;
  /** Conteúdo da capa colorida (tela inicial). Quando existe, substitui a barra de título. */
  capa?: ReactNode;
  acoes?: ReactNode;
  children: ReactNode;
  /** Muda a cada passo, para animar a entrada do conteúdo. */
  chave?: string | number;
}) {
  return (
    <div className="min-h-dvh bg-fundo sm:flex sm:items-start sm:justify-center sm:py-8">
      <div className="relative flex min-h-dvh w-full flex-col bg-white sm:min-h-[760px] sm:max-w-md sm:overflow-hidden sm:rounded-[2.25rem] sm:shadow-2xl sm:shadow-primaria/15 sm:ring-1 sm:ring-black/5">
        {capa ? (
          <header
            className={`relative overflow-hidden rounded-b-[2rem] px-5 pb-7 text-white ${classeFundoCapa(aparencia.fundo_capa)}`}
            style={{ paddingTop: 'calc(env(safe-area-inset-top) + 1.25rem)' }}
          >
            <div aria-hidden className="pointer-events-none absolute -top-16 -right-16 size-56 rounded-full bg-white/10" />
            <div aria-hidden className="pointer-events-none absolute -bottom-20 -left-10 size-48 rounded-full bg-secundaria/40 blur-2xl" />
            <div className="relative flex items-center gap-3">
              <Logo aparencia={aparencia} tamanho={48} claro />
              <div className="min-w-0">
                <p className="truncate text-xl font-extrabold">{aparencia.nome_app}</p>
                {aparencia.subtitulo && <p className="truncate text-sm font-medium text-white/80">{aparencia.subtitulo}</p>}
              </div>
            </div>
            <div className="relative mt-6">{capa}</div>
            <ElementoDecorativo tipo={faixa ? aparencia.elemento_capa : 'nenhum'} className="relative mt-6" />
          </header>
        ) : (
          <header className="sticky top-0 z-30 bg-gradient-to-r from-primaria to-escura text-white shadow-md shadow-primaria/20" style={{ paddingTop: 'env(safe-area-inset-top)' }}>
            <div className="flex h-14 items-center gap-1 px-1.5">
              {aoVoltar ? (
                <button
                  type="button"
                  onClick={aoVoltar}
                  aria-label="Voltar"
                  className="flex size-11 shrink-0 items-center justify-center rounded-full transition active:bg-white/20"
                >
                  <ArrowLeft className="size-6" aria-hidden />
                </button>
              ) : (
                <span className="pl-2"><Logo aparencia={aparencia} tamanho={32} claro /></span>
              )}
              <h1 className="min-w-0 flex-1 truncate px-2 text-[1.15rem] font-semibold">{titulo}</h1>
              {direita && <span className="shrink-0 pr-3 text-sm font-semibold text-white/80">{direita}</span>}
            </div>
            {progresso !== undefined && (
              <div className="h-1 bg-white/20" aria-hidden>
                <div className="h-full rounded-r-full bg-white transition-[width] duration-300 ease-out" style={{ width: `${Math.round(progresso * 100)}%` }} />
              </div>
            )}
          </header>
        )}

        <main key={chave} className="entrar flex-1 space-y-6 px-5 pt-6 pb-8">
          {children}
        </main>

        {acoes && (
          <div
            className="sticky bottom-0 z-30 space-y-2 border-t border-slate-200/80 bg-white/95 px-4 pt-3 backdrop-blur-md"
            style={{ paddingBottom: 'max(0.75rem, env(safe-area-inset-bottom))' }}
          >
            {acoes}
          </div>
        )}
      </div>
    </div>
  );
}
