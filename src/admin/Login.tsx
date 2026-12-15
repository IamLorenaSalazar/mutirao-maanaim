import { useState } from 'react';
import { ArrowRight, BarChart3, Bus, CircleUserRound, Eye, EyeOff, KeyRound, ShieldCheck, Sheet } from 'lucide-react';
import type { DadosPublicos, Sessao } from '../../shared/tipos';
import { chamar, mensagemDe } from '../api';
import { Aviso, Botao, cx, Entrada } from '../components/ui';
import { Logo } from '../components/Moldura';
import { classeFundoCapa, ElementoDecorativo } from '../components/ElementoDecorativo';

type Aparencia = DadosPublicos['aparencia'];

const DESTAQUES = [
  { icone: BarChart3, titulo: 'Inscrições ao vivo', texto: 'Números por equipe, chegadas e transporte.' },
  { icone: Bus, titulo: 'Vans organizadas', texto: 'Quem vai em cada van, na ida e na volta.' },
  { icone: Sheet, titulo: 'Tudo na planilha', texto: 'Cada mudança aparece na planilha do Google.' },
];

/** Tela de entrada da organização: marca à esquerda (computador) ou em cima (celular), formulário ao lado. */
export function Login({ aparencia, aviso, aoEntrar }: { aparencia: Aparencia; aviso?: string; aoEntrar: (s: Sessao) => void }) {
  const [login, setLogin] = useState('');
  const [senha, setSenha] = useState('');
  const [verSenha, setVerSenha] = useState(false);
  const [capsLock, setCapsLock] = useState(false);
  const [erro, setErro] = useState('');
  const [ocupado, setOcupado] = useState(false);

  async function entrar(e: React.FormEvent) {
    e.preventDefault();
    setErro('');
    if (!login.trim()) return setErro('Digite o seu usuário.');
    if (!senha) return setErro('Digite a sua senha.');
    setOcupado(true);
    try {
      aoEntrar(await chamar<Sessao>('POST', '/auth/login', { login: login.trim(), senha }));
    } catch (e) {
      setErro(mensagemDe(e));
    } finally {
      setOcupado(false);
    }
  }

  const conferirCaps = (e: React.KeyboardEvent<HTMLInputElement>) => setCapsLock(e.getModifierState?.('CapsLock') ?? false);

  return (
    <div className="min-h-dvh bg-fundo lg:grid lg:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)]">
      {/* ------------------------------------------------ marca */}
      <aside
        className={cx(
          'relative isolate flex flex-col overflow-hidden text-white',
          'rounded-b-[2rem] px-6 pt-[max(1.75rem,env(safe-area-inset-top))] pb-16 lg:rounded-none lg:px-14 lg:py-12',
          classeFundoCapa(aparencia.fundo_capa),
        )}
      >
        {/* luzes de fundo */}
        <div aria-hidden className="pointer-events-none absolute -top-24 -right-24 -z-10 size-80 rounded-full bg-secundaria/35 blur-3xl" />
        <div aria-hidden className="pointer-events-none absolute -bottom-32 -left-20 -z-10 size-96 rounded-full bg-white/10 blur-3xl" />
        <div
          aria-hidden
          className="pointer-events-none absolute inset-0 -z-10 opacity-[0.07]"
          style={{ backgroundImage: 'radial-gradient(circle at 1px 1px, #fff 1px, transparent 0)', backgroundSize: '22px 22px' }}
        />

        <div className="flex items-center gap-3">
          <Logo aparencia={aparencia} tamanho={48} claro />
          <div className="min-w-0">
            <p className="truncate font-titulo text-xl font-bold">{aparencia.nome_app}</p>
            <p className="text-xs font-semibold tracking-[0.16em] text-white/70 uppercase">Organização</p>
          </div>
        </div>

        <div className="mt-8 lg:mt-auto lg:max-w-lg">
          <span className="inline-flex items-center gap-2 rounded-full bg-white/12 px-3 py-1.5 text-xs font-semibold tracking-wide ring-1 ring-white/20 backdrop-blur">
            <span className="size-1.5 rounded-full bg-emerald-300" aria-hidden /> Área restrita da equipe
          </span>
          <h1 className="mt-4 font-titulo text-3xl leading-tight font-bold text-white lg:text-[2.75rem]">
            Acompanhe o mutirão <span className="text-white/75">em tempo real.</span>
          </h1>
          <p className="mt-3 hidden max-w-md text-base text-white/75 lg:block">
            Inscrições, vans, chegadas e configurações do evento num só lugar.
          </p>
        </div>

        <ul className="mt-10 hidden gap-3 lg:grid">
          {DESTAQUES.map(({ icone: Icone, titulo, texto }) => (
            <li key={titulo} className="flex items-center gap-4 rounded-2xl bg-white/[0.07] p-4 ring-1 ring-white/10 backdrop-blur-sm">
              <span className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-white/12 ring-1 ring-white/15">
                <Icone className="size-5" aria-hidden />
              </span>
              <span>
                <span className="block font-semibold">{titulo}</span>
                <span className="block text-sm text-white/70">{texto}</span>
              </span>
            </li>
          ))}
        </ul>

        <div className="mt-auto hidden pt-10 lg:block">
          <ElementoDecorativo tipo={aparencia.elemento_capa} className="max-w-sm opacity-90" />
          {aparencia.texto_rodape && <p className="mt-4 text-sm text-white/60">{aparencia.texto_rodape}</p>}
        </div>
      </aside>

      {/* ------------------------------------------------ formulário */}
      <main className="relative -mt-10 flex justify-center px-4 pb-[max(2rem,env(safe-area-inset-bottom))] lg:mt-0 lg:items-center lg:px-10 lg:py-12">
        <div className="surgir w-full max-w-md">
          <div className="rounded-[1.75rem] border border-slate-200/80 bg-white p-6 shadow-xl shadow-slate-900/[0.06] sm:p-8 lg:border-0 lg:bg-transparent lg:p-0 lg:shadow-none">
            <div className="flex size-12 items-center justify-center rounded-2xl bg-primaria/[0.08] text-primaria">
              <ShieldCheck className="size-6" aria-hidden />
            </div>
            <h2 className="mt-4 text-2xl font-bold text-slate-900 lg:text-3xl">Entrar no painel</h2>
            <p className="mt-1.5 text-slate-600">Use o seu usuário e a senha que a organização passou para você.</p>

            {aviso && <div className="mt-5"><Aviso tipo="sucesso">{aviso}</Aviso></div>}

            <form className="mt-6 space-y-5" onSubmit={entrar} noValidate>
              <div>
                <label htmlFor="llogin" className="mb-1.5 block text-sm font-semibold text-slate-700">Usuário</label>
                <div className="relative">
                  <CircleUserRound className="pointer-events-none absolute top-1/2 left-4 size-5 -translate-y-1/2 text-slate-400" aria-hidden />
                  <Entrada
                    id="llogin"
                    autoComplete="username"
                    autoCapitalize="none"
                    autoCorrect="off"
                    spellCheck={false}
                    placeholder="seu.usuario"
                    className="pl-12"
                    value={login}
                    onChange={(e) => setLogin(e.target.value)}
                    aria-invalid={!!erro && !login.trim()}
                  />
                </div>
              </div>

              <div>
                <label htmlFor="lsenha" className="mb-1.5 block text-sm font-semibold text-slate-700">Senha</label>
                <div className="relative">
                  <KeyRound className="pointer-events-none absolute top-1/2 left-4 size-5 -translate-y-1/2 text-slate-400" aria-hidden />
                  <Entrada
                    id="lsenha"
                    type={verSenha ? 'text' : 'password'}
                    autoComplete="current-password"
                    placeholder="Sua senha"
                    className="pr-14 pl-12"
                    value={senha}
                    onChange={(e) => setSenha(e.target.value)}
                    onKeyDown={conferirCaps}
                    onKeyUp={conferirCaps}
                    onBlur={() => setCapsLock(false)}
                  />
                  <button
                    type="button"
                    onClick={() => setVerSenha((v) => !v)}
                    aria-label={verSenha ? 'Esconder senha' : 'Mostrar senha'}
                    aria-pressed={verSenha}
                    className="absolute top-1/2 right-2 flex size-10 -translate-y-1/2 items-center justify-center rounded-xl text-slate-500 transition hover:bg-slate-100 hover:text-slate-800"
                  >
                    {verSenha ? <EyeOff className="size-5" aria-hidden /> : <Eye className="size-5" aria-hidden />}
                  </button>
                </div>
                {capsLock && <p className="mt-1.5 text-sm font-medium text-amber-700">A tecla Caps Lock está ligada.</p>}
              </div>

              {erro && <Aviso tipo="erro">{erro}</Aviso>}

              <Botao grande type="submit" carregando={ocupado} className="group w-full">
                Entrar <ArrowRight className="size-5 transition group-hover:translate-x-0.5" aria-hidden />
              </Botao>
            </form>

            <p className="mt-5 text-sm text-slate-500">
              Esqueceu a senha? Entre em contato com a COPAMES.
            </p>
          </div>

          <div className="mt-6 flex items-center justify-center px-1 text-sm lg:justify-start">
            <span className="inline-flex items-center gap-1.5 text-slate-500">
              <ShieldCheck className="size-4 text-emerald-600" aria-hidden /> Conexão protegida
            </span>
          </div>
        </div>
      </main>
    </div>
  );
}
