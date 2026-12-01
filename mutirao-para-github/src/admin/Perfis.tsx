import { useEffect, useMemo, useState } from 'react';
import { Check, Lock, Plus, Save, ShieldCheck, Trash2, Users } from 'lucide-react';
import { ACOES, MENUS, PERFIL_ADMIN, type Acao, type Menu, type Perfil, type Permissao } from '../../shared/tipos';
import { chamar, mensagemDe } from '../api';
import { Aviso, Botao, Carregando, Cartao, cx, Entrada } from '../components/ui';
import { ABAS, GRUPOS } from './menus';
import type { ContextoPainel } from './Painel';

type Dados = { perfis: Perfil[]; usuarios: Record<string, number> };

/** Menus liberáveis, na mesma ordem e com o mesmo ícone do menu lateral. */
const MENUS_POR_GRUPO = GRUPOS.map((g) => ({
  ...g,
  itens: ABAS.filter((a) => a.grupo === g.id && a.precisa).map((a) => ({ ...a, menu: a.precisa as Menu })),
})).filter((g) => g.itens.length);

const acoesDoMenu = (m: Menu) => (Object.entries(ACOES) as [Acao, (typeof ACOES)[Acao]][]).filter(([, a]) => (a.menus as readonly Menu[]).includes(m));

/** Ações que só fazem sentido com algum dos seus menus liberado. */
function limparAcoes(permissoes: Permissao[]): Permissao[] {
  return permissoes.filter((p) => !(p in ACOES) || (ACOES[p as Acao].menus as readonly Menu[]).some((m) => permissoes.includes(m)));
}

export default function Perfis({ ctx }: { ctx: ContextoPainel }) {
  const [dados, setDados] = useState<Dados | null>(null);
  const [perfis, setPerfis] = useState<Perfil[]>([]);
  const [sel, setSel] = useState(0);
  const [erro, setErro] = useState('');
  const [msg, setMsg] = useState<{ tipo: 'sucesso' | 'erro'; texto: string } | null>(null);
  const [ocupado, setOcupado] = useState(false);

  const carregar = async () => {
    try {
      const d = await chamar<Dados>('GET', '/admin/perfis');
      setDados(d);
      setPerfis(d.perfis);
      // Abre no primeiro perfil que dá para mudar (o Administrador é fixo).
      setSel((atual) => (atual > 0 && atual < d.perfis.length ? atual : Math.max(0, d.perfis.findIndex((p) => !p.fixo && p.nome !== ctx.sessao.perfil))));
      setErro('');
    } catch (e) {
      setErro(mensagemDe(e));
    }
  };
  useEffect(() => {
    carregar();
  }, []);

  const alterado = useMemo(() => !!dados && JSON.stringify(perfis) !== JSON.stringify(dados.perfis), [perfis, dados]);

  if (erro && !dados) return <Aviso tipo="erro">{erro}</Aviso>;
  if (!dados) return <Carregando />;

  const atual = perfis[sel] ?? perfis[0];
  const souAdmin = ctx.sessao.perfil === PERFIL_ADMIN;
  // Quem não é Administrador não edita o próprio perfil e só libera o que ele mesmo tem.
  const travado = (p: Perfil) => p.fixo || (!souAdmin && p.nome === ctx.sessao.perfil);
  const alcance = (k: Permissao) => souAdmin || ctx.pode(k);

  const mudar = (fn: (p: Perfil) => Perfil) => {
    setMsg(null);
    setPerfis((l) => l.map((x, i) => (i === sel ? fn(x) : x)));
  };
  const alternar = (k: Permissao) =>
    mudar((p) => ({ ...p, permissoes: limparAcoes(p.permissoes.includes(k) ? p.permissoes.filter((y) => y !== k) : [...p.permissoes, k]) }));
  const todos = (ligar: boolean) =>
    mudar((p) => ({
      ...p,
      permissoes: ligar
        ? limparAcoes([...new Set([...p.permissoes, ...(Object.keys(MENUS) as Menu[]).filter(alcance), ...(Object.keys(ACOES) as Acao[]).filter(alcance)])])
        : [],
    }));

  function novo() {
    let nome = 'Novo perfil';
    for (let n = 2; perfis.some((p) => p.nome === nome); n++) nome = `Novo perfil ${n}`;
    setPerfis((l) => [...l, { nome, permissoes: ['menu_resumo', 'menu_inscricoes'], fixo: false }]);
    setSel(perfis.length);
    setMsg(null);
  }

  function apagar() {
    if (!atual || travado(atual)) return;
    setPerfis((l) => l.filter((_, i) => i !== sel));
    setSel(0);
  }

  async function salvar() {
    setOcupado(true);
    setMsg(null);
    try {
      await chamar('PUT', '/admin/perfis', { perfis: perfis.filter((p) => !p.fixo) });
      await carregar();
      setMsg({ tipo: 'sucesso', texto: 'Perfis salvos. Quem já está no painel vê a mudança ao recarregar a página.' });
    } catch (e) {
      setMsg({ tipo: 'erro', texto: mensagemDe(e) });
    } finally {
      setOcupado(false);
    }
  }

  const qtdMenus = (p: Perfil) => p.permissoes.filter((x) => x in MENUS).length;

  return (
    <div className="space-y-5">
      <Aviso tipo="info">
        Escolha um perfil e marque os <strong>menus</strong> que ele pode abrir. Alguns menus têm ações extras (por exemplo, baixar Excel).
        Quem não tem usuário é tratado como <strong>Voluntário</strong>: só faz e consulta a própria inscrição.
      </Aviso>

      <div className="grid gap-5 lg:grid-cols-[18rem_1fr]">
        {/* Lista de perfis */}
        <div className="space-y-3">
          <ul className="space-y-2" aria-label="Perfis">
            {perfis.map((p, i) => {
              const ativo = i === sel;
              const usuarios = dados.usuarios[p.nome] ?? 0;
              return (
                <li key={i}>
                  <button
                    type="button"
                    onClick={() => {
                      setSel(i);
                      // No celular o editor fica embaixo da lista: leva a pessoa até ele.
                      if (window.innerWidth < 1024) requestAnimationFrame(() => document.getElementById('editor-perfil')?.scrollIntoView({ behavior: 'smooth', block: 'start' }));
                    }}
                    aria-current={ativo ? 'true' : undefined}
                    className={cx(
                      'flex w-full items-center gap-3 rounded-2xl border p-3 text-left transition',
                      ativo ? 'border-primaria bg-primaria/[0.06] shadow-sm' : 'border-slate-200 bg-white hover:border-slate-300',
                    )}
                  >
                    <span className={cx('flex size-10 shrink-0 items-center justify-center rounded-xl', ativo ? 'bg-primaria text-white' : 'bg-slate-100 text-slate-500')}>
                      {p.fixo ? <Lock className="size-5" aria-hidden /> : <ShieldCheck className="size-5" aria-hidden />}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-bold text-slate-900">{p.nome || 'Sem nome'}</span>
                      <span className="block text-xs text-slate-500">
                        {p.fixo ? 'Acesso total' : `${qtdMenus(p)} de ${Object.keys(MENUS).length} menus`}
                        {' • '}
                        <Users className="inline size-3 align-[-1px]" aria-hidden /> {usuarios} {usuarios === 1 ? 'usuário' : 'usuários'}
                      </span>
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
          <Botao variante="secundario" onClick={novo}><Plus className="size-4" aria-hidden /> Novo perfil</Botao>
        </div>

        {/* Editor do perfil escolhido */}
        {atual && (
          <Cartao id="editor-perfil" className="scroll-mt-28 space-y-5">
            <div className="flex flex-wrap items-end gap-3">
              <label className="min-w-0 flex-1">
                <span className="mb-1.5 block text-sm font-semibold text-slate-700">Nome do perfil</span>
                <Entrada value={atual.nome} disabled={travado(atual)} maxLength={40} onChange={(e) => mudar((p) => ({ ...p, nome: e.target.value }))} />
              </label>
              {!travado(atual) && (
                <>
                  <Botao variante="secundario" onClick={() => todos(true)}>Liberar tudo</Botao>
                  <Botao variante="secundario" onClick={() => todos(false)}>Tirar tudo</Botao>
                  <Botao variante="perigo" aria-label={`Apagar perfil ${atual.nome}`} onClick={apagar}><Trash2 className="size-4" aria-hidden /></Botao>
                </>
              )}
            </div>

            {atual.fixo ? (
              <Aviso tipo="info">O perfil <strong>Administrador</strong> sempre acessa todos os menus, inclusive a <strong>Conexão</strong> com a planilha. Ele não pode ser mudado.</Aviso>
            ) : travado(atual) ? (
              <Aviso tipo="alerta">Este é o seu perfil. Só um Administrador pode mudá-lo.</Aviso>
            ) : null}

            {MENUS_POR_GRUPO.map((g) => (
              <fieldset key={g.id} className="space-y-2">
                <legend className="mb-1 text-[0.7rem] font-bold tracking-[0.14em] text-slate-400 uppercase">{g.rotulo}</legend>
                <div className="grid gap-2 xl:grid-cols-2">
                  {g.itens.map((m) => {
                    const ligado = atual.permissoes.includes(m.menu);
                    const bloqueado = travado(atual) || (!ligado && !alcance(m.menu));
                    const Icone = m.icone;
                    const acoes = acoesDoMenu(m.menu);
                    return (
                      <div key={m.menu} className={cx('rounded-2xl border p-3 transition', ligado ? 'border-primaria/40 bg-primaria/[0.04]' : 'border-slate-200 bg-white')}>
                        <label className={cx('flex items-center gap-3', bloqueado ? 'cursor-not-allowed' : 'cursor-pointer')}>
                          <span className={cx('flex size-9 shrink-0 items-center justify-center rounded-lg', ligado ? 'bg-primaria text-white' : 'bg-slate-100 text-slate-500')}>
                            <Icone className="size-[1.05rem]" aria-hidden />
                          </span>
                          <span className="min-w-0 flex-1">
                            <span className="block font-semibold text-slate-900">{m.rotulo}</span>
                            <span className="block text-xs leading-snug text-slate-500">{m.descricao}</span>
                          </span>
                          <Chave ligado={ligado} desativado={bloqueado} aoMudar={() => alternar(m.menu)} rotulo={`Liberar menu ${m.rotulo}`} />
                        </label>
                        {ligado && acoes.length > 0 && (
                          <div className="mt-3 space-y-1 border-t border-slate-200/80 pt-2.5 pl-12">
                            {acoes.map(([k, a]) => {
                              const marcado = atual.permissoes.includes(k);
                              const off = travado(atual) || (!marcado && !alcance(k));
                              return (
                                <label key={k} className={cx('flex min-h-9 items-center gap-2.5 text-sm', off ? 'cursor-not-allowed text-slate-400' : 'cursor-pointer text-slate-700')}>
                                  <input type="checkbox" className="size-[1.1rem] accent-[var(--cor-primaria)]" checked={marcado} disabled={off} onChange={() => alternar(k)} />
                                  {a.rotulo}
                                </label>
                              );
                            })}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </fieldset>
            ))}

            <div className="flex flex-wrap gap-x-5 gap-y-1 rounded-xl bg-slate-50 px-4 py-3 text-sm text-slate-600">
              <span className="inline-flex items-center gap-1.5"><Check className="size-4 text-emerald-600" aria-hidden /> <strong>Minha senha</strong>: todos os perfis</span>
              <span className="inline-flex items-center gap-1.5"><Lock className="size-4 text-slate-400" aria-hidden /> <strong>Conexão</strong>: só Administrador</span>
            </div>
          </Cartao>
        )}
      </div>

      {msg && <Aviso tipo={msg.tipo}>{msg.texto}</Aviso>}
      <div className="sticky bottom-3 z-10 flex flex-wrap items-center gap-3 rounded-2xl border border-slate-200 bg-white/90 p-3 shadow-lg backdrop-blur">
        <Botao onClick={salvar} carregando={ocupado} disabled={!alterado}><Save className="size-4" aria-hidden /> Salvar perfis</Botao>
        {alterado ? (
          <>
            <span className="text-sm font-medium text-amber-700">Há mudanças não salvas</span>
            <Botao variante="secundario" onClick={() => { setPerfis(dados.perfis); setSel(0); setMsg(null); }}>Desfazer</Botao>
          </>
        ) : (
          <span className="text-sm text-slate-500">Tudo salvo</span>
        )}
      </div>
    </div>
  );
}

function Chave({ ligado, desativado, aoMudar, rotulo }: { ligado: boolean; desativado: boolean; aoMudar: () => void; rotulo: string }) {
  return (
    <span className="relative inline-flex shrink-0">
      <input type="checkbox" role="switch" aria-label={rotulo} className="peer sr-only" checked={ligado} disabled={desativado} onChange={aoMudar} />
      <span
        aria-hidden
        className={cx(
          'flex h-7 w-12 items-center rounded-full p-0.5 transition peer-focus-visible:ring-2 peer-focus-visible:ring-primaria peer-focus-visible:ring-offset-2',
          ligado ? 'bg-primaria' : 'bg-slate-300',
          desativado && 'opacity-50',
        )}
      >
        <span className={cx('size-6 rounded-full bg-white shadow transition', ligado && 'translate-x-5')} />
      </span>
    </span>
  );
}
