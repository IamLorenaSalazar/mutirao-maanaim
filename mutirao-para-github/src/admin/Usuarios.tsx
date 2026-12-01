import { useEffect, useState } from 'react';
import { KeyRound, ShieldCheck, UserPlus } from 'lucide-react';
import { PERFIL_ADMIN, type Perfil, type UsuarioPublico } from '../../shared/tipos';
import { chamar, ErroApi, mensagemDe } from '../api';
import { Aviso, Botao, Campo, Carregando, Cartao, Entrada, Selecao } from '../components/ui';
import type { ContextoPainel } from './Painel';

type Dados = { usuarios: UsuarioPublico[]; perfis: Perfil[] };

export default function Usuarios({ ctx, irParaPerfis }: { ctx: ContextoPainel; irParaPerfis?: () => void }) {
  const [dados, setDados] = useState<Dados | null>(null);
  const [erro, setErro] = useState('');
  const [msg, setMsg] = useState<{ tipo: 'sucesso' | 'erro'; texto: string } | null>(null);
  const [senhaMostrada, setSenhaMostrada] = useState<{ nome: string; senha: string } | null>(null);

  const carregar = async () => {
    try {
      setDados(await chamar<Dados>('GET', '/admin/usuarios'));
      setErro('');
    } catch (e) {
      setErro(mensagemDe(e));
    }
  };
  useEffect(() => {
    carregar();
  }, []);

  async function alterar(u: UsuarioPublico, mudanca: Partial<UsuarioPublico>) {
    setMsg(null);
    try {
      await chamar('PUT', '/admin/usuarios', { login: u.login, ...mudanca });
      await carregar();
      setMsg({ tipo: 'sucesso', texto: `${u.nome} atualizado.` });
    } catch (e) {
      setMsg({ tipo: 'erro', texto: mensagemDe(e) });
    }
  }

  async function redefinir(u: UsuarioPublico) {
    setMsg(null);
    try {
      const r = await chamar<{ senha_provisoria: string }>('POST', '/admin/usuarios/redefinir-senha', { login: u.login });
      setSenhaMostrada({ nome: u.nome, senha: r.senha_provisoria });
      await carregar();
    } catch (e) {
      setMsg({ tipo: 'erro', texto: mensagemDe(e) });
    }
  }

  if (erro && !dados) return <Aviso tipo="erro">{erro}</Aviso>;
  if (!dados) return <Carregando />;

  return (
    <div className="space-y-6">
      {senhaMostrada && (
        <Aviso tipo="alerta" titulo={`Senha provisória de ${senhaMostrada.nome}`}>
          <span className="my-1 block font-mono text-2xl font-bold tracking-widest">{senhaMostrada.senha}</span>
          Anote e passe para a pessoa. Ela aparece só agora. No primeiro acesso, a pessoa vai criar a própria senha.
          <span className="mt-2 block"><Botao variante="secundario" onClick={() => setSenhaMostrada(null)}>Já anotei</Botao></span>
        </Aviso>
      )}
      {msg && <Aviso tipo={msg.tipo}>{msg.texto}</Aviso>}

      <NovoUsuario perfis={dados.perfis} aoCriar={async (nome, senha) => { setSenhaMostrada({ nome, senha }); await carregar(); }} />

      <section className="space-y-3">
        <h2 className="text-xl font-bold">Usuários ({dados.usuarios.length})</h2>
        <ul className="space-y-2.5">
          {dados.usuarios.map((u) => {
            const voce = u.login === ctx.sessao.login;
            return (
              <li key={u.login} className={`flex flex-wrap items-center gap-3 rounded-2xl border bg-white p-4 ${u.ativo ? 'border-slate-200' : 'border-slate-200 opacity-60'}`}>
                <div className="min-w-0 flex-1">
                  <p className="font-bold">{u.nome} {voce && <span className="text-sm font-medium text-slate-500">(você)</span>}</p>
                  <p className="text-sm text-slate-600">Usuário: <b>{u.login}</b>{u.trocar_senha ? ' • aguardando primeiro acesso' : ''}{!u.ativo ? ' • desativado' : ''}</p>
                </div>
                <Selecao aria-label={`Perfil de ${u.nome}`} className="!min-h-11 !w-auto !py-1.5 !text-base" value={u.perfil} disabled={voce}
                  onChange={(e) => alterar(u, { perfil: e.target.value })}>
                  {dados.perfis.map((p) => <option key={p.nome}>{p.nome}</option>)}
                </Selecao>
                <Botao variante="secundario" onClick={() => redefinir(u)}><KeyRound className="size-4" aria-hidden /> Nova senha</Botao>
                {!voce && (
                  <Botao variante={u.ativo ? 'perigo' : 'secundario'} onClick={() => alterar(u, { ativo: !u.ativo })}>
                    {u.ativo ? 'Desativar' : 'Reativar'}
                  </Botao>
                )}
              </li>
            );
          })}
        </ul>
      </section>

      <Aviso tipo="info">
        O que cada perfil pode ver e fazer é definido no menu <strong>Perfis</strong>.
        {irParaPerfis && <span className="mt-2 block"><Botao variante="secundario" onClick={irParaPerfis}><ShieldCheck className="size-4" aria-hidden /> Abrir Perfis</Botao></span>}
      </Aviso>
    </div>
  );
}

function NovoUsuario({ perfis, aoCriar }: { perfis: Perfil[]; aoCriar: (nome: string, senha: string) => Promise<void> }) {
  const [aberto, setAberto] = useState(false);
  const [login, setLogin] = useState('');
  const [nome, setNome] = useState('');
  const [perfil, setPerfil] = useState(perfis.find((p) => p.nome !== PERFIL_ADMIN)?.nome ?? PERFIL_ADMIN);
  const [erros, setErros] = useState<Record<string, string>>({});
  const [ocupado, setOcupado] = useState(false);

  async function criar() {
    setOcupado(true);
    setErros({});
    try {
      const r = await chamar<{ senha_provisoria: string }>('POST', '/admin/usuarios', { login, nome, perfil });
      await aoCriar(nome.toUpperCase(), r.senha_provisoria);
      setLogin('');
      setNome('');
      setAberto(false);
    } catch (e) {
      setErros(e instanceof ErroApi && Object.keys(e.campos).length ? e.campos : { geral: mensagemDe(e) });
    } finally {
      setOcupado(false);
    }
  }

  if (!aberto) return <Botao onClick={() => setAberto(true)}><UserPlus className="size-4" aria-hidden /> Novo usuário</Botao>;
  return (
    <Cartao className="max-w-2xl space-y-4">
      <h2 className="text-xl font-bold">Novo usuário</h2>
      <div className="grid gap-4 sm:grid-cols-2">
        <Campo rotulo="Usuário (login)" erro={erros.login} id="nlogin" ajuda="Sem espaços nem acentos. Ex.: maria.silva">
          <Entrada id="nlogin" autoCapitalize="none" autoCorrect="off" spellCheck={false} value={login}
            onChange={(e) => setLogin(e.target.value.toLowerCase().replace(/s+/g, ""))} />
        </Campo>
        <Campo rotulo="Nome completo" erro={erros.nome} id="nnome"><Entrada id="nnome" className="uppercase" value={nome} onChange={(e) => setNome(e.target.value)} /></Campo>
      </div>
      <Campo rotulo="Perfil" erro={erros.perfil} id="nperf">
        <Selecao id="nperf" value={perfil} onChange={(e) => setPerfil(e.target.value)}>
          {perfis.map((p) => <option key={p.nome}>{p.nome}</option>)}
        </Selecao>
      </Campo>
      {erros.geral && <Aviso tipo="erro">{erros.geral}</Aviso>}
      <p className="text-sm text-slate-600">Uma senha provisória será criada. A pessoa entra com o usuário e essa senha, e cria a própria senha no primeiro acesso.</p>
      <div className="flex gap-3">
        <Botao onClick={criar} carregando={ocupado}>Criar usuário</Botao>
        <Botao variante="secundario" onClick={() => setAberto(false)}>Cancelar</Botao>
      </div>
    </Cartao>
  );
}
