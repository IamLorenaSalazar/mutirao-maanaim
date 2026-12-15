import type { ReactNode } from 'react';
import type { Aparencia } from '../../shared/tipos';

/** claro = para usar sobre fundo colorido (fica com fundo branco). */
export function Logo({ aparencia, tamanho = 56, claro }: { aparencia: Aparencia; tamanho?: number; claro?: boolean }) {
  if (aparencia.logo) {
    return (
      <img src={aparencia.logo} alt="" width={tamanho} height={tamanho}
        className={`shrink-0 rounded-2xl object-contain ${claro ? 'bg-white p-1 shadow-sm' : ''}`} style={{ width: tamanho, height: tamanho }} />
    );
  }
  return (
    <div
      className={`flex shrink-0 items-center justify-center rounded-2xl font-black ${claro ? 'bg-white text-primaria shadow-sm' : 'bg-primaria text-white'}`}
      style={{ width: tamanho, height: tamanho, fontSize: tamanho * 0.42 }}
      aria-hidden
    >
      {aparencia.nome_app.trim().charAt(0).toUpperCase() || 'M'}
    </div>
  );
}

export function Moldura({ aparencia, children, compacto }: { aparencia: Aparencia; children: ReactNode; compacto?: boolean }) {
  return (
    <div className="fundo-decorado flex min-h-dvh flex-col">
      <header className={compacto ? 'px-4 pt-5 pb-3' : 'px-4 pt-8 pb-5'}>
        <div className="mx-auto flex max-w-2xl items-center gap-3">
          <Logo aparencia={aparencia} tamanho={compacto ? 44 : 56} />
          <div className="min-w-0">
            <p className={compacto ? 'text-xl font-extrabold text-primaria' : 'text-2xl font-extrabold text-primaria sm:text-3xl'}>{aparencia.nome_app}</p>
            {aparencia.subtitulo && <p className="font-medium text-secundaria">{aparencia.subtitulo}</p>}
          </div>
        </div>
      </header>
      <main className="flex-1 px-3 pb-8 sm:px-4">
        <div className="mx-auto max-w-2xl">{children}</div>
      </main>
      {aparencia.texto_rodape && (
        <footer className="px-4 py-6 text-center text-sm text-slate-500">{aparencia.texto_rodape}</footer>
      )}
    </div>
  );
}
