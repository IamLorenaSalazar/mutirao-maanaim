import { lazy, Suspense, useCallback, useEffect, useState } from 'react';
import { CalendarDays, Database, Lock, LogOut, Menu, Plus, X } from 'lucide-react';
import { APARENCIA_PADRAO, PERFIL_ADMIN, type DadosPublicos, type Evento, type Permissao, type Sessao } from '../../shared/tipos';
import { erroSenha, formatarCPF } from '../../shared/validacao';
import { chamar, ErroApi, mensagemDe } from '../api';
import { Aviso, Botao, Campo, Carregando, Cartao, cx, Entrada, TelaErro, Vazio } from '../components/ui';
import { Logo } from '../components/Moldura';
import { TelaApp } from '../components/TelaApp';
import { ElementoDecorativo } from '../components/ElementoDecorativo';

const Resumo = lazy(() => import('./Resumo'));
const Inscricoes = lazy(() => import('./Inscricoes'));
const Vans = lazy(() => import('./Vans'));
const Consultar = lazy(() => import('./Consultar'));
const Relatorios = lazy(() => import('./Relatorios'));
const Visitas = lazy(() => import('./Visitas'));
const Eventos = lazy(() => import('./Eventos'));
const Listas = lazy(() => import('./Listas'));
const AparenciaTela = lazy(() => import('./Aparencia'));
const Identidade = lazy(() => import('./Identidade'));
const Formulario = lazy(() => import('./Formulario'));
const Usuarios = lazy(() => import('./Usuarios'));
const Perfis = lazy(() => import('./Perfis'));
const Conexao = lazy(() => import('./Conexao'));

import { ABAS, GRUPOS, type Aba } from './menus';
import { Login } from './Login';

export interface ContextoPainel {
  sessao: Sessao;
  publico: DadosPublicos | null;
  evento: Evento | null;
  eventos: Evento[];
  recarregarEventos: () => Promise<void>;
  aoMudarPublico: () => Promise<void> | void;
  pode: (p: Permissao) => boolean;
}

export default function Painel({ publico, aoMudarPublico }: { publico: DadosPublicos | null; aoMudarPublico: () => Promise<void> | void }) {
  const [sessao, setSessao] = useState<Sessao | null | undefined>(undefined);
  const [erro, setErro] = useState('');
  const [avisoLogin, setAvisoLogin] = useState('');

  const verificar = useCallback(async () => {
    setErro('');
    try {
      setSessao(await chamar<Sessao>('GET', '/auth/eu'));
    } catch (e) {
      if (e instanceof ErroApi && e.status === 401) setSessao(null);
      else setErro(mensagemDe(e));
    }
  }, []);

  useEffect(() => {
    verificar();
  }, [verificar]);

  const aparencia = publico?.aparencia ?? APARENCIA_PADRAO;
  if (erro) return <TelaErro mensagem={erro} aoTentar={verificar} />;
  if (sessao === undefined) return <Carregando />;
  if (sessao === null) return <Login aparencia={aparencia} aviso={avisoLogin} aoEntrar={(s) => { setAvisoLogin(''); setSessao(s); }} />;
  if (sessao.trocar_senha) {
    return (
      <TelaApp aparencia={aparencia} titulo="Crie sua senha" aoVoltar={() => sair(setSessao)}>
        <Aviso tipo="info">Por segurança, troque a senha provisória por uma só sua antes de continuar.</Aviso>
        <TrocarSenha aoTrocar={setSessao} />
      </TelaApp>
    );
  }
  return (
    <Area
      sessao={sessao}
      publico={publico}
      aoMudarPublico={aoMudarPublico}
      aoSair={() => sair(setSessao)}
      aoEntrarDeNovo={async (msg) => {
        setAvisoLogin(msg);
        await aoMudarPublico();
        await sair(setSessao);
      }}
    />
  );
}

async function sair(setSessao: (s: null) => void) {
  try {
    await chamar('POST', '/auth/sair', {});
  } finally {
    setSessao(null);
  }
}

export function TrocarSenha({ aoTrocar }: { aoTrocar: (s: Sessao) => void }) {
  const [atual, setAtual] = useState('');
  const [nova, setNova] = useState('');
  const [repetir, setRepetir] = useState('');
  const [erros, setErros] = useState<Record<string, string>>({});
  const [ok, setOk] = useState(false);
  const [ocupado, setOcupado] = useState(false);

  async function salvar(e: React.FormEvent) {
    e.preventDefault();
    setOk(false);
    const er: Record<string, string> = {};
    if (erroSenha(nova)) er.nova = erroSenha(nova);
    if (nova !== repetir) er.repetir = 'As senhas não são iguais';
    setErros(er);
    if (Object.keys(er).length) return;
    setOcupado(true);
    try {
      const s = await chamar<Sessao>('POST', '/auth/trocar-senha', { atual, nova });
      setOk(true);
      setAtual('');
      setNova('');
      setRepetir('');
      aoTrocar(s);
    } catch (e) {
      setErros(e instanceof ErroApi && Object.keys(e.campos).length ? e.campos : { geral: mensagemDe(e) });
    } finally {
      setOcupado(false);
    }
  }

  return (
    <form className="space-y-5" onSubmit={salvar}>
      <Campo rotulo="Senha atual" erro={erros.atual} id="sa">
        <Entrada id="sa" type="password" autoComplete="current-password" value={atual} onChange={(e) => setAtual(e.target.value)} />
      </Campo>
      <Campo rotulo="Nova senha" erro={erros.nova} id="sn" ajuda="Pelo menos 8 caracteres, com letras e números.">
        <Entrada id="sn" type="password" autoComplete="new-password" value={nova} onChange={(e) => setNova(e.target.value)} />
      </Campo>
      <Campo rotulo="Repita a nova senha" erro={erros.repetir} id="sr">
        <Entrada id="sr" type="password" autoComplete="new-password" value={repetir} onChange={(e) => setRepetir(e.target.value)} />
      </Campo>
      {erros.geral && <Aviso tipo="erro">{erros.geral}</Aviso>}
      {ok && <Aviso tipo="sucesso">Senha alterada.</Aviso>}
      <Botao grande type="submit" carregando={ocupado}>Salvar nova senha</Botao>
    </form>
  );
}

function Area({ sessao, publico, aoMudarPublico, aoSair, aoEntrarDeNovo }: { sessao: Sessao; publico: DadosPublicos | null; aoMudarPublico: () => Promise<void> | void; aoSair: () => void; aoEntrarDeNovo: (msg: string) => void }) {
  const pode = (p: Permissao) => sessao.permissoes.includes(p);
  // No acesso inicial (sem planilha), o menu aparece completo, mas só a Conexão funciona:
  // as outras abas leem e gravam na planilha.
  const abas = sessao.configuracao
    ? ABAS
    : ABAS.filter((a) => (!a.precisa || pode(a.precisa)) && (!a.soAdministrador || sessao.perfil === PERFIL_ADMIN));
  const bloqueada = (id: Aba) => !!sessao.configuracao && id !== 'conexao';
  const [aba, setAbaInterna] = useState<Aba>(sessao.configuracao ? 'conexao' : abas[0]?.id ?? 'conta');
  const [menuAberto, setMenuAberto] = useState(false);
  const [eventos, setEventos] = useState<Evento[]>([]);
  const [eventoId, setEventoId] = useState('');
  const [erro, setErro] = useState('');
  const aparencia = publico?.aparencia ?? APARENCIA_PADRAO;

  const setAba = (a: Aba) => {
    setAbaInterna(a);
    setMenuAberto(false);
    window.scrollTo({ top: 0 });
  };

  const recarregarEventos = useCallback(async () => {
    if (sessao.configuracao) return;
    try {
      const lista = await chamar<Evento[]>('GET', '/admin/eventos');
      setEventos(lista);
      setEventoId((atual) => (lista.some((e) => e.id === atual) ? atual : (lista.find((e) => e.situacao === 'Aberto') ?? lista[0])?.id ?? ''));
      setErro('');
    } catch (e) {
      setErro(mensagemDe(e));
    }
  }, [sessao.configuracao]);

  useEffect(() => {
    recarregarEventos();
  }, [recarregarEventos]);

  // Fecha o menu do celular com a tecla Esc.
  useEffect(() => {
    if (!menuAberto) return;
    const fechar = (e: KeyboardEvent) => e.key === 'Escape' && setMenuAberto(false);
    window.addEventListener('keydown', fechar);
    return () => window.removeEventListener('keydown', fechar);
  }, [menuAberto]);

  const evento = eventos.find((e) => e.id === eventoId) ?? null;
  const abaAtual = abas.find((a) => a.id === aba);
  const ctx: ContextoPainel = { sessao, publico, evento, eventos, recarregarEventos, aoMudarPublico, pode };
  const iniciais = sessao.nome.replace(/\(.*\)/, '').trim().split(/\s+/).map((p) => p[0]).slice(0, 2).join('') || 'A';

  const marca = (
    <div className="px-5 pt-6 pb-5">
      <div className="flex items-center gap-3">
        <Logo aparencia={aparencia} tamanho={42} />
        <div className="min-w-0">
          <p className="truncate font-titulo text-lg font-bold text-primaria">{aparencia.nome_app}</p>
          <p className="truncate text-xs font-semibold tracking-[0.12em] text-secundaria uppercase">Organização</p>
        </div>
      </div>
      <ElementoDecorativo tipo={aparencia.elemento_painel} className="mt-4" />
    </div>
  );

  const navegacao = (
    <nav className="flex-1 space-y-6 overflow-y-auto px-3 pb-4" aria-label="Seções do painel">
      {GRUPOS.map((g) => {
        const itens = abas.filter((a) => a.grupo === g.id);
        if (!itens.length) return null;
        return (
          <div key={g.id} className="space-y-1">
            <p className="px-3 pb-1 text-[0.7rem] font-bold tracking-[0.14em] text-slate-400 uppercase">{g.rotulo}</p>
            {itens.map((a) => {
              const ativa = aba === a.id;
              const trancada = bloqueada(a.id);
              const Icone = trancada ? Lock : a.icone;
              return (
                <button
                  key={a.id}
                  type="button"
                  onClick={() => setAba(a.id)}
                  aria-current={ativa ? 'page' : undefined}
                  className={cx(
                    'group relative flex min-h-11 w-full items-center gap-3 rounded-xl px-3 text-left text-[0.95rem] font-medium transition',
                    ativa ? 'bg-primaria/[0.08] font-semibold text-primaria' : trancada ? 'text-slate-400 hover:bg-slate-50' : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900',
                  )}
                >
                  {ativa && <span className="absolute top-2 bottom-2 left-0 w-1 rounded-r-full bg-primaria" aria-hidden />}
                  <span
                    className={cx(
                      'flex size-8 shrink-0 items-center justify-center rounded-lg transition',
                      ativa ? 'bg-primaria text-white shadow-sm shadow-primaria/30' : 'bg-slate-100 text-slate-500 group-hover:bg-white group-hover:shadow-sm',
                    )}
                  >
                    <Icone className="size-[1.05rem]" aria-hidden />
                  </span>
                  <span className="truncate">{a.rotulo}</span>
                </button>
              );
            })}
          </div>
        );
      })}
    </nav>
  );

  const usuario = (
    <div className="m-3 flex items-center gap-3 rounded-2xl border border-slate-200 bg-papel p-3">
      <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-primaria to-escura text-sm font-bold text-white ring-2 ring-secundaria/30">{iniciais}</span>
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-semibold text-slate-900">{sessao.nome}</p>
        <p className="truncate text-xs text-slate-500">{sessao.perfil}</p>
      </div>
      <button type="button" onClick={aoSair} aria-label="Sair" title="Sair" className="flex size-10 items-center justify-center rounded-xl text-slate-500 transition hover:bg-white hover:text-red-600">
        <LogOut className="size-5" aria-hidden />
      </button>
    </div>
  );

  const seletorEvento =
    !bloqueada(aba) && abaAtual?.usaEvento && eventos.length > 0 ? (
      <label className="flex min-w-0 items-center gap-2 rounded-xl border border-slate-200 bg-white py-1 pr-1 pl-3 shadow-sm">
        <CalendarDays className="size-4 shrink-0 text-primaria" aria-hidden />
        <span className="sr-only">Evento</span>
        <select
          value={eventoId}
          onChange={(e) => setEventoId(e.target.value)}
          className="min-h-9 min-w-0 flex-1 cursor-pointer rounded-lg bg-transparent pr-2 text-[0.95rem] font-semibold text-slate-800 outline-none"
        >
          {eventos.map((e) => (
            <option key={e.id} value={e.id}>
              {e.nome} • {e.data.split('-').reverse().join('/')} {e.situacao === 'Aberto' ? '• aberto' : '• fechado'}
            </option>
          ))}
        </select>
      </label>
    ) : null;

  const selo = sessao.configuracao ? (
    <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-100 px-3 py-1.5 text-xs font-bold text-amber-900">
      <span className="size-2 rounded-full bg-amber-500" aria-hidden /> Planilha não conectada
    </span>
  ) : (
    <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-100 px-3 py-1.5 text-xs font-bold text-emerald-900">
      <span className="relative flex size-2" aria-hidden>
        <span className="absolute inline-flex size-full animate-ping rounded-full bg-emerald-400 opacity-60" />
        <span className="relative inline-flex size-2 rounded-full bg-emerald-500" />
      </span>
      Planilha conectada
    </span>
  );

  return (
    <div className="painel min-h-dvh bg-fundo lg:flex">
      {/* Menu lateral (computador) */}
      <aside className="sticky top-0 hidden h-dvh w-72 shrink-0 flex-col border-r border-slate-200/80 bg-white lg:flex">
        {marca}
        {navegacao}
        {usuario}
      </aside>

      {/* Menu do celular */}
      {menuAberto && (
        <div className="fixed inset-0 z-50 lg:hidden" role="dialog" aria-modal="true" aria-label="Menu">
          <button type="button" aria-label="Fechar menu" className="absolute inset-0 bg-slate-900/40 backdrop-blur-[2px]" onClick={() => setMenuAberto(false)} />
          <aside className="gaveta absolute inset-y-0 left-0 flex w-[86%] max-w-xs flex-col bg-white shadow-2xl" style={{ paddingTop: 'env(safe-area-inset-top)' }}>
            <div className="flex items-start justify-between">
              {marca}
              <button type="button" onClick={() => setMenuAberto(false)} aria-label="Fechar menu" className="mt-5 mr-3 flex size-10 items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100">
                <X className="size-5" aria-hidden />
              </button>
            </div>
            {navegacao}
            {usuario}
          </aside>
        </div>
      )}

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 border-b border-slate-200/80 bg-white/85 backdrop-blur-md" style={{ paddingTop: 'env(safe-area-inset-top)' }}>
          <div className="flex items-center gap-3 px-4 py-3 lg:px-8 lg:py-4">
            <button type="button" onClick={() => setMenuAberto(true)} aria-label="Abrir menu" className="flex size-11 shrink-0 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-700 lg:hidden">
              <Menu className="size-5" aria-hidden />
            </button>
            <div className="min-w-0 flex-1">
              <h1 className="truncate text-lg font-bold text-primaria lg:text-2xl">{abaAtual?.rotulo}</h1>
              {abaAtual?.descricao && <p className="hidden truncate text-sm text-slate-500 sm:block">{abaAtual.descricao}</p>}
            </div>
            <div className="hidden items-center gap-3 md:flex">
              {seletorEvento && <div className="w-80 max-w-[40vw]">{seletorEvento}</div>}
              {selo}
            </div>
          </div>
          {seletorEvento && <div className="px-4 pb-3 md:hidden">{seletorEvento}</div>}
        </header>

        <main key={aba} className="entrar mx-auto w-full max-w-7xl flex-1 space-y-5 px-4 py-5 lg:px-8 lg:py-7">
          {erro && <Aviso tipo="erro">{erro}</Aviso>}
          {bloqueada(aba) ? (
            <Vazio
              icone={Lock}
              titulo={`${abaAtual?.rotulo} fica liberado depois da conexão`}
              texto="Esta parte usa os dados guardados na planilha do Google. Conecte a planilha na aba Conexão para liberar."
              acao={<Botao onClick={() => setAba('conexao')}><Database className="size-4" aria-hidden /> Ir para Conexão</Botao>}
            />
          ) : abaAtual?.usaEvento && !evento ? (
            <Vazio
              icone={CalendarDays}
              titulo="Nenhum evento cadastrado"
              texto={pode('menu_eventos') ? 'Crie o primeiro mutirão para abrir as inscrições e acompanhar tudo por aqui.' : 'Quando a organização criar um evento, as inscrições aparecem aqui.'}
              acao={pode('menu_eventos') ? <Botao onClick={() => setAba('eventos')}><Plus className="size-4" aria-hidden /> Criar evento</Botao> : undefined}
            />
          ) : (
            <Suspense fallback={<Carregando />}>
              {aba === 'resumo' && <Resumo ctx={ctx} />}
              {aba === 'inscricoes' && <Inscricoes ctx={ctx} />}
              {aba === 'consultar' && <Consultar ctx={ctx} />}
              {aba === 'relatorios' && <Relatorios ctx={ctx} />}
              {aba === 'vans' && <Vans ctx={ctx} />}
            {aba === 'visitas' && <Visitas ctx={ctx} />}
              {aba === 'eventos' && <Eventos ctx={ctx} />}
              {aba === 'formulario' && <Formulario ctx={ctx} />}
              {aba === 'listas' && <Listas ctx={ctx} />}
              {aba === 'identidade' && <Identidade ctx={ctx} />}
            {aba === 'aparencia' && <AparenciaTela ctx={ctx} />}
              {aba === 'usuarios' && <Usuarios ctx={ctx} irParaPerfis={ctx.pode('menu_perfis') ? () => setAba('perfis') : undefined} />}
              {aba === 'perfis' && <Perfis ctx={ctx} />}
              {aba === 'conexao' && <Conexao ctx={ctx} aoPrecisarEntrarDeNovo={aoEntrarDeNovo} />}
              {aba === 'conta' && (
                <Cartao className="max-w-lg space-y-4">
                  <h2 className="text-xl font-bold">Trocar minha senha</h2>
                  <TrocarSenha aoTrocar={() => undefined} />
                </Cartao>
              )}
            </Suspense>
          )}
        </main>
      </div>
    </div>
  );
}
