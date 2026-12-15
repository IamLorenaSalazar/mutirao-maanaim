import { useEffect, useMemo, useState } from 'react';
import { CheckCircle2, ChevronDown, Code2, Copy, ExternalLink, FileKey2, Link2, ListOrdered, PlugZap, RefreshCw, Save, XCircle } from 'lucide-react';
import modeloScript from '../../scripts/conexao-apps-script.gs?raw';
import { chamar, ErroApi, mensagemDe } from '../api';
import { AreaTexto, Aviso, Botao, Campo, Carregando, Cartao, Entrada } from '../components/ui';
import type { ContextoPainel } from './Painel';

interface Estado {
  modo: 'google' | 'local' | 'configuracao';
  metodo: 'appsscript' | 'conta_servico' | null;
  url: string;
  origem: 'painel' | 'netlify' | 'local' | null;
  planilha_id: string;
  email: string;
  atualizado_em: string;
  atualizado_por: string;
  funcionando: boolean;
  versao_script: number;
  versao_atual: number;
}

type Mensagem = { tipo: 'sucesso' | 'erro'; texto: string } | null;

/** Token aleatório de 48 caracteres (letras e números), gerado no navegador. */
function novoToken(): string {
  const letras = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789';
  const bytes = new Uint8Array(48);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => letras[b % letras.length]).join('');
}

const CHAVE_TOKEN = 'mm_token_script_pendente';

/** O token gerado fica guardado até a conexão ser salva, para não mudar ao trocar de aba. */
function tokenPendente(): string {
  try {
    const t = sessionStorage.getItem(CHAVE_TOKEN);
    if (t) return t;
    const novo = novoToken();
    sessionStorage.setItem(CHAVE_TOKEN, novo);
    return novo;
  } catch {
    return novoToken();
  }
}

function guardarTokenPendente(t: string) {
  try {
    if (t) sessionStorage.setItem(CHAVE_TOKEN, t);
    else sessionStorage.removeItem(CHAVE_TOKEN);
  } catch {
    /* segue sem guardar */
  }
}

async function copiarTexto(texto: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(texto);
    return true;
  } catch {
    // Sem permissão para a área de transferência: copia pelo jeito antigo.
    const t = document.createElement('textarea');
    t.value = texto;
    t.style.position = 'absolute';
    t.style.left = '-9999px';
    document.body.appendChild(t);
    t.select();
    const ok = document.execCommand('copy');
    t.remove();
    return ok;
  }
}

export default function Conexao({ ctx, aoPrecisarEntrarDeNovo }: { ctx: ContextoPainel; aoPrecisarEntrarDeNovo: (msg: string) => void }) {
  const [estado, setEstado] = useState<Estado | null>(null);
  const [erroCarga, setErroCarga] = useState('');

  const carregar = async () => {
    try {
      setEstado(await chamar<Estado>('GET', '/admin/conexao'));
      setErroCarga('');
    } catch (e) {
      setErroCarga(mensagemDe(e));
    }
  };
  useEffect(() => {
    carregar();
  }, []);

  /** Depois de salvar: recarrega, ou pede para entrar de novo (troca de planilha / primeiro acesso). */
  const aoSalvar = async (r: { titulo: string; entrar_de_novo: boolean }, definirMsg: (m: Mensagem) => void) => {
    if (r.entrar_de_novo) {
      aoPrecisarEntrarDeNovo(
        `Planilha “${r.titulo}” conectada. Entre de novo com o usuário e a senha inicial do administrador: o app vai pedir para você criar uma senha nova.`,
      );
      return;
    }
    await carregar();
    await ctx.aoMudarPublico();
    definirMsg({ tipo: 'sucesso', texto: `Conexão salva com a planilha “${r.titulo}”.` });
  };

  if (erroCarga && !estado) return <Aviso tipo="erro">{erroCarga}</Aviso>;
  if (!estado) return <Carregando />;

  const conectado = estado.modo === 'google' && estado.funcionando;

  return (
    <div className="max-w-4xl space-y-4">
      {ctx.sessao.configuracao && (
        <Aviso tipo="alerta" titulo="Modo de configuração">
          O app ainda não está ligado a uma planilha do Google (ou a conexão parou de funcionar). Enquanto isso, as inscrições ficam fechadas. Siga o passo a passo abaixo.
        </Aviso>
      )}

      <Cartao className={`!p-5 ${conectado ? '!border-emerald-200 !bg-emerald-50/80' : ''}`}>
        <div className="flex flex-wrap items-start gap-3">
          {conectado ? <Link2 className="mt-0.5 size-6 shrink-0 text-emerald-700" aria-hidden /> : <XCircle className="mt-0.5 size-6 shrink-0 text-red-600" aria-hidden />}
          <div className="min-w-0 flex-1 space-y-1">
            <p className="text-lg font-bold">
              {estado.modo === 'configuracao'
                ? 'Nenhuma planilha conectada'
                : estado.modo === 'local'
                  ? 'Usando o arquivo de teste do computador'
                  : estado.funcionando
                    ? 'Conectado à planilha Google'
                    : 'A planilha não está respondendo'}
            </p>
            {estado.modo === 'google' && (
              <p className="text-sm text-slate-600">
                {estado.metodo === 'appsscript' ? 'Pelo script da planilha (App da Web)' : 'Pela conta de serviço do Google Cloud'}
                {estado.origem === 'netlify' ? ' • configurada nas variáveis do Netlify' : ''}
                {estado.atualizado_em ? ` • alterada em ${new Date(estado.atualizado_em).toLocaleString('pt-BR')}` : ''}
              </p>
            )}
          </div>
          {estado.planilha_id && (
            <a
              href={`https://docs.google.com/spreadsheets/d/${estado.planilha_id}/edit`}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex min-h-11 items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 font-semibold text-primaria"
            >
              Abrir a planilha <ExternalLink className="size-4" aria-hidden />
            </a>
          )}
        </div>
      </Cartao>

      {estado.metodo === 'appsscript' && estado.versao_script > 0 && estado.versao_script < estado.versao_atual && (
        <Aviso tipo="alerta" titulo={`Atualize o script da planilha (versão ${estado.versao_script} → ${estado.versao_atual})`}>
          A versão nova aguenta melhor muita gente se inscrevendo ao mesmo tempo. Clique em “Copiar código atualizado” abaixo, cole na planilha
          (Extensões › Apps Script), salve e faça Implantar › Gerenciar implantações › editar › Nova versão. A URL e o token continuam os mesmos.
        </Aviso>
      )}

      <ConexaoScript estado={estado} aoSalvar={aoSalvar} />

      <details className="group rounded-3xl border border-slate-200 bg-white/70" open={estado.metodo === 'conta_servico' && estado.origem === 'painel'}>
        <summary className="flex min-h-14 cursor-pointer list-none items-center gap-2 px-5 font-semibold text-slate-700">
          <ChevronDown className="size-5 transition group-open:rotate-180" aria-hidden />
          Avançado: conectar com conta de serviço do Google Cloud
        </summary>
        <div className="border-t border-slate-200 p-5">
          <ConexaoContaServico estado={estado} aoSalvar={aoSalvar} />
        </div>
      </details>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Forma principal: script colado na planilha, publicado como App da Web
// ---------------------------------------------------------------------------

function ConexaoScript({ estado, aoSalvar }: { estado: Estado; aoSalvar: (r: { titulo: string; entrar_de_novo: boolean }, m: (m: Mensagem) => void) => Promise<void> }) {
  const jaSalvo = estado.metodo === 'appsscript';
  const [token, setToken] = useState(() => {
    if (!jaSalvo) return tokenPendente();
    try {
      return sessionStorage.getItem(CHAVE_TOKEN) ?? '';
    } catch {
      return '';
    }
  });
  const [url, setUrl] = useState(jaSalvo ? estado.url : '');
  /** Token de um script que já está instalado (ex.: o mesmo do site publicado), colado à mão. */
  const [colarToken, setColarToken] = useState(false);
  const [tokenColado, setTokenColado] = useState('');
  const [verCodigo, setVerCodigo] = useState(false);
  const [copiado, setCopiado] = useState('');
  const [erros, setErros] = useState<Record<string, string>>({});
  const [msg, setMsg] = useState<Mensagem>(null);
  const [ocupado, setOcupado] = useState<'' | 'testar' | 'salvar'>('');

  const codigo = useMemo(() => (token ? modeloScript.replace('__TOKEN__', token) : ''), [token]);
  const [buscandoToken, setBuscandoToken] = useState(false);
  const [erroToken, setErroToken] = useState('');

  /** Copia o código mais novo do script com o token que já está salvo (não precisa salvar a conexão de novo). */
  async function copiarAtualizado() {
    setBuscandoToken(true);
    setErroToken('');
    try {
      const r = await chamar<{ token: string }>('GET', '/admin/conexao/token');
      if (await copiarTexto(modeloScript.replace('__TOKEN__', r.token))) {
        setCopiado('atualizado');
        setTimeout(() => setCopiado(''), 2500);
      }
    } catch (e) {
      setErroToken(mensagemDe(e));
    } finally {
      setBuscandoToken(false);
    }
  }

  async function copiar(oque: 'codigo' | 'token') {
    if (await copiarTexto(oque === 'codigo' ? codigo : token)) {
      setCopiado(oque);
      setTimeout(() => setCopiado(''), 2500);
    }
  }

  async function enviar(acao: 'testar' | 'salvar') {
    setOcupado(acao);
    setErros({});
    setMsg(null);
    try {
      const corpo = { metodo: 'appsscript', url: url.trim(), token: token || (colarToken ? tokenColado.trim() : '') };
      if (acao === 'testar') {
        const r = await chamar<{ titulo: string }>('POST', '/admin/conexao/testar', corpo);
        setMsg({ tipo: 'sucesso', texto: `Conexão funcionando com a planilha “${r.titulo}”. As abas foram conferidas. Agora clique em Salvar conexão.` });
      } else {
        const r = await chamar<{ titulo: string; entrar_de_novo: boolean }>('PUT', '/admin/conexao', corpo);
        guardarTokenPendente('');
        await aoSalvar(r, setMsg);
      }
    } catch (e) {
      if (e instanceof ErroApi && Object.keys(e.campos).length) setErros(e.campos);
      setMsg({ tipo: 'erro', texto: mensagemDe(e) });
    } finally {
      setOcupado('');
    }
  }

  const passos: React.ReactNode[] = [
    <>Crie uma planilha nova no <a className="font-semibold text-primaria underline" href="https://sheets.new" target="_blank" rel="noopener noreferrer">Google Sheets</a> e dê um nome (ex.: <em>Inscrições Mutirão</em>).</>,
    <>Na planilha, vá em <strong>Extensões › Apps Script</strong>.</>,
    <>Apague o código que aparece e cole o código do botão abaixo. Ele já vem com o seu token.</>,
    <>Clique em <strong>Salvar</strong> (ícone de disquete).</>,
    <>Clique em <strong>Implantar › Nova implantação</strong>. Na engrenagem, escolha <strong>App da Web</strong>. Em <strong>Executar como</strong>: <em>Eu</em>. Em <strong>Quem pode acessar</strong>: <em>Qualquer pessoa</em>. Clique em <strong>Implantar</strong> e autorize com sua conta Google.</>,
    <>Copie a <strong>URL do app da Web</strong> (termina em <code className="rounded bg-slate-100 px-1 text-sm">/exec</code>), cole abaixo e clique em <strong>Testar conexão</strong>. Depois, em <strong>Salvar conexão</strong>.</>,
  ];

  return (
    <>
      <Cartao className="space-y-4 !p-5">
        <h2 className="flex items-center gap-2 text-lg font-bold"><ListOrdered className="size-5 text-primaria" aria-hidden /> Passo a passo (uma única vez)</h2>
        <ol className="list-decimal space-y-2.5 pl-6 leading-relaxed text-slate-800">
          {passos.map((p, i) => (
            <li key={i}>
              {p}
              {i === 2 && (
                <div className="mt-2.5 space-y-2">
                  {token ? (
                    <div className="flex flex-wrap gap-2">
                      <Botao onClick={() => copiar('codigo')}>
                        <Copy className="size-4" aria-hidden /> {copiado === 'codigo' ? 'Código copiado!' : 'Copiar código do script'}
                      </Botao>
                      <Botao variante="secundario" onClick={() => setVerCodigo((v) => !v)}>
                        <Code2 className="size-4" aria-hidden /> {verCodigo ? 'Esconder código' : 'Ver código'}
                      </Botao>
                    </div>
                  ) : (
                    <div className="space-y-2 rounded-2xl border border-slate-200 bg-slate-50 p-3 text-sm text-slate-700">
                      <p>O script já está instalado. Para atualizar o código mantendo o mesmo token, copie abaixo e faça uma <strong>Nova versão</strong> da implantação.</p>
                      <div className="flex flex-wrap gap-2">
                        <Botao onClick={copiarAtualizado} carregando={buscandoToken}>
                          <Copy className="size-4" aria-hidden /> {copiado === 'atualizado' ? 'Código copiado!' : 'Copiar código atualizado'}
                        </Botao>
                        <Botao variante="secundario" onClick={() => { const t = novoToken(); guardarTokenPendente(t); setToken(t); }}>
                          <RefreshCw className="size-4" aria-hidden /> Gerar com token novo
                        </Botao>
                      </div>
                      {erroToken && <p className="font-medium text-red-700">{erroToken}</p>}
                    </div>
                  )}
                  {verCodigo && codigo && (
                    <pre className="max-h-80 overflow-auto rounded-2xl bg-slate-900 p-4 text-xs leading-relaxed text-slate-100">{codigo}</pre>
                  )}
                </div>
              )}
            </li>
          ))}
        </ol>
        <p className="text-sm text-slate-500">
          Se o Google mostrar “App não verificado”, clique em <em>Avançado › Acessar (não seguro)</em>. É o seu próprio script.
        </p>
      </Cartao>

      <Cartao className="space-y-5 !p-5">
        <h2 className="flex items-center gap-2 text-lg font-bold"><Link2 className="size-5 text-primaria" aria-hidden /> Dados da conexão</h2>
        <Campo rotulo="URL do App da Web" erro={erros.url} id="cx-url">
          <Entrada id="cx-url" placeholder="https://script.google.com/macros/s/.../exec" value={url} onChange={(e) => setUrl(e.target.value)} />
        </Campo>
        <Campo rotulo="Token de segurança" erro={erros.token} ajuda="Já está dentro do código do script. Não compartilhe.">
          {token ? (
            <div className="flex flex-wrap items-center gap-2">
              <code className="min-w-0 flex-1 break-all rounded-xl border-2 border-slate-200 bg-slate-50 px-4 py-3 text-sm">{token}</code>
              <Botao variante="secundario" onClick={() => copiar('token')}>
                <Copy className="size-4" aria-hidden /> {copiado === 'token' ? 'Copiado' : 'Copiar'}
              </Botao>
            </div>
          ) : colarToken ? (
            <div className="space-y-2">
              <Entrada
                id="cx-token-colado"
                type="password"
                autoComplete="off"
                placeholder="Cole aqui o token do script que já está na planilha"
                value={tokenColado}
                onChange={(e) => setTokenColado(e.target.value)}
              />
              <button type="button" className="text-sm font-semibold text-slate-600 underline underline-offset-4" onClick={() => { setColarToken(false); setTokenColado(''); }}>
                Cancelar e manter o token salvo
              </button>
            </div>
          ) : (
            <div className="space-y-2">
              <p className="flex items-center gap-1.5 rounded-xl border-2 border-slate-200 bg-slate-50 px-4 py-3 text-slate-600">
                <CheckCircle2 className="size-4 text-emerald-600" aria-hidden /> Token salvo (oculto por segurança)
              </p>
              <button type="button" className="text-sm font-semibold text-primaria underline underline-offset-4" onClick={() => setColarToken(true)}>
                Colar token existente
              </button>
            </div>
          )}
        </Campo>
        {token && jaSalvo && (
          <Aviso tipo="alerta">
            Você gerou um código novo. Cole-o na planilha, salve e faça uma <strong>nova implantação</strong> antes de salvar aqui, senão a conexão atual para de funcionar.
          </Aviso>
        )}
        {msg && <Aviso tipo={msg.tipo}>{msg.texto}</Aviso>}
        <div className="flex flex-col gap-3 sm:flex-row">
          <Botao variante="secundario" carregando={ocupado === 'testar'} disabled={!!ocupado} onClick={() => enviar('testar')}>
            <PlugZap className="size-4" aria-hidden /> Testar conexão
          </Botao>
          <Botao carregando={ocupado === 'salvar'} disabled={!!ocupado} onClick={() => enviar('salvar')}>
            <Save className="size-4" aria-hidden /> Salvar conexão
          </Botao>
        </div>
        <p className="text-sm text-slate-500">
          A URL e o token ficam guardados no servidor do app, criptografados. Quem se inscreve nunca vê o token, e todos os aparelhos usam a mesma conexão.
        </p>
      </Cartao>
    </>
  );
}

// ---------------------------------------------------------------------------
// Alternativa: conta de serviço do Google Cloud
// ---------------------------------------------------------------------------

function ConexaoContaServico({ estado, aoSalvar }: { estado: Estado; aoSalvar: (r: { titulo: string; entrar_de_novo: boolean }, m: (m: Mensagem) => void) => Promise<void> }) {
  const jaSalvo = estado.metodo === 'conta_servico';
  const [planilha, setPlanilha] = useState(jaSalvo ? estado.planilha_id : '');
  const [email, setEmail] = useState(jaSalvo ? estado.email : '');
  const [chave, setChave] = useState('');
  const [arquivo, setArquivo] = useState('');
  const [colar, setColar] = useState(false);
  const [erros, setErros] = useState<Record<string, string>>({});
  const [msg, setMsg] = useState<Mensagem>(null);
  const [ocupado, setOcupado] = useState<'' | 'testar' | 'salvar'>('');

  function usarJSON(texto: string, origem: string): boolean {
    try {
      const json = JSON.parse(texto.trim());
      if (!json.client_email || !json.private_key) return false;
      setEmail(String(json.client_email).trim());
      setChave(String(json.private_key));
      setArquivo(`${origem}${json.project_id ? ` • projeto ${json.project_id}` : ''}`);
      setErros({});
      return true;
    } catch {
      return false;
    }
  }

  async function lerArquivo(f?: File) {
    if (f && !usarJSON(await f.text(), f.name)) setErros({ chave: 'Este arquivo não é a chave da conta de serviço.' });
  }

  async function enviar(acao: 'testar' | 'salvar') {
    setOcupado(acao);
    setErros({});
    setMsg(null);
    try {
      const corpo = { metodo: 'conta_servico', planilha_id: planilha, email, chave };
      if (acao === 'testar') {
        const r = await chamar<{ titulo: string }>('POST', '/admin/conexao/testar', corpo);
        setMsg({ tipo: 'sucesso', texto: `Conexão funcionando com a planilha “${r.titulo}”.` });
      } else {
        await aoSalvar(await chamar<{ titulo: string; entrar_de_novo: boolean }>('PUT', '/admin/conexao', corpo), setMsg);
      }
    } catch (e) {
      if (e instanceof ErroApi && Object.keys(e.campos).length) setErros(e.campos);
      setMsg({ tipo: 'erro', texto: mensagemDe(e) });
    } finally {
      setOcupado('');
    }
  }

  return (
    <div className="space-y-5">
      <p className="text-slate-600">
        Para quem já tem um projeto no Google Cloud com a Google Sheets API ativada e uma conta de serviço com chave JSON.
      </p>
      <Campo rotulo="Chave da conta de serviço (arquivo JSON)" erro={erros.chave || erros.email}>
        {!colar ? (
          <div className="space-y-2">
            <label
              onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => {
                e.preventDefault();
                lerArquivo(e.dataTransfer.files?.[0]);
              }}
              className="flex min-h-14 cursor-pointer items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-primaria/30 bg-primaria/5 px-4 font-semibold text-primaria"
            >
              <FileKey2 className="size-5" aria-hidden /> {arquivo ? 'Trocar arquivo' : 'Escolher ou arrastar o arquivo JSON'}
              <input type="file" accept=".json,application/json" className="sr-only" onChange={(e) => { lerArquivo(e.target.files?.[0]); e.target.value = ''; }} />
            </label>
            <button type="button" className="min-h-10 text-sm font-semibold text-slate-600 underline underline-offset-4" onClick={() => setColar(true)}>
              Colar o conteúdo do arquivo
            </button>
          </div>
        ) : (
          <div className="space-y-2">
            <AreaTexto aria-label="Conteúdo do arquivo JSON" className="min-h-32 font-mono text-xs" placeholder='{ "type": "service_account", ... }'
              onChange={(e) => usarJSON(e.target.value, 'conteúdo colado')} />
            <button type="button" className="min-h-10 text-sm font-semibold text-slate-600 underline underline-offset-4" onClick={() => setColar(false)}>
              Usar o arquivo
            </button>
          </div>
        )}
        {arquivo && <p className="mt-1 flex items-center gap-1.5 text-sm font-medium text-emerald-700"><CheckCircle2 className="size-4" aria-hidden /> Chave carregada: {arquivo}</p>}
        {jaSalvo && !chave && <p className="mt-1 text-sm text-slate-500">Já existe uma chave salva para {estado.email}.</p>}
      </Campo>
      {email && (
        <p className="rounded-2xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-950">
          Compartilhe a planilha com <strong className="break-all">{email}</strong> como <strong>Editor</strong>.
        </p>
      )}
      <Campo rotulo="Endereço da planilha" erro={erros.planilha_id} id="cs-planilha">
        <Entrada id="cs-planilha" placeholder="https://docs.google.com/spreadsheets/d/.../edit" value={planilha} onChange={(e) => setPlanilha(e.target.value)} />
      </Campo>
      {msg && <Aviso tipo={msg.tipo}>{msg.texto}</Aviso>}
      <div className="flex flex-col gap-3 sm:flex-row">
        <Botao variante="secundario" carregando={ocupado === 'testar'} disabled={!!ocupado} onClick={() => enviar('testar')}>
          <PlugZap className="size-4" aria-hidden /> Testar conexão
        </Botao>
        <Botao carregando={ocupado === 'salvar'} disabled={!!ocupado} onClick={() => enviar('salvar')}>
          <Save className="size-4" aria-hidden /> Salvar conexão
        </Botao>
      </div>
    </div>
  );
}
