// Tipos e listas fixas compartilhados entre site e servidor.

import type { CampoExtra, ValorExtra } from './campos';

export const TIPOS_IDA = {
  propriaSexta: 'Condução própria (sexta-feira)',
  propriaSabado: 'Condução própria (sábado) - chegar antes das 07:00h',
  van: 'Transporte (van) - somente na sexta-feira',
} as const;

export const CHEGADAS = {
  sextaManha: 'Chegarei sexta-feira pela manhã (até 12 horas)',
  sextaTarde: 'Chegarei sexta-feira à tarde (entre 12h e 17h)',
  sextaNoite: 'Chegarei sexta-feira à noite (a partir das 17 horas)',
  sabadoCedo: 'Chegarei sábado antes das 07:00h',
} as const;

export const CHEGADAS_SEXTA = [CHEGADAS.sextaManha, CHEGADAS.sextaTarde, CHEGADAS.sextaNoite];

/** Refeições do mutirão, em ordem, e a partir de qual chegada a pessoa já está presente. */
export const REFEICOES: { nome: string; presentesSeChegou: string[] }[] = [
  { nome: 'Sexta - almoço', presentesSeChegou: [CHEGADAS.sextaManha] },
  { nome: 'Sexta - café da tarde', presentesSeChegou: [CHEGADAS.sextaManha, CHEGADAS.sextaTarde] },
  { nome: 'Sexta - janta', presentesSeChegou: [CHEGADAS.sextaManha, CHEGADAS.sextaTarde, CHEGADAS.sextaNoite] },
  { nome: 'Sábado - café da manhã', presentesSeChegou: Object.values(CHEGADAS) },
  { nome: 'Sábado - almoço', presentesSeChegou: Object.values(CHEGADAS) },
  { nome: 'Sábado - café da tarde', presentesSeChegou: Object.values(CHEGADAS) },
  { nome: 'Sábado - janta', presentesSeChegou: Object.values(CHEGADAS) },
];

export const STATUS = ['Pendente', 'Confirmada', 'Recusada', 'Cancelada'] as const;
export type Status = (typeof STATUS)[number];

/** Menus do painel que podem ser liberados por perfil (Conexão e Minha senha não entram: são fixos). */
export const MENUS = {
  menu_resumo: 'Resumo',
  menu_inscricoes: 'Inscrições',
  menu_vans: 'Vans',
  menu_consultar: 'Consultar inscrições',
  menu_relatorios: 'Relatórios',
  menu_visitas: 'Acompanhar visitas',
  menu_eventos: 'Eventos',
  menu_formulario: 'Perguntas extras',
  menu_listas: 'Listas e pontos',
  menu_identidade: 'Identidade visual',
  menu_aparencia: 'Aparência',
  menu_usuarios: 'Usuários',
  menu_perfis: 'Perfis',
} as const;
export type Menu = keyof typeof MENUS;

/** O que a pessoa pode fazer dentro dos menus. `menus`: em quais menus a opção faz diferença. */
export const ACOES = {
  ver_dados_pessoais: { rotulo: 'Ver CPF e data de nascimento completos', menus: ['menu_inscricoes', 'menu_vans', 'menu_relatorios'] },
  editar_inscricoes: { rotulo: 'Mudar status e observações das inscrições', menus: ['menu_inscricoes'] },
  editar_vans: { rotulo: 'Organizar quem vai em cada van', menus: ['menu_vans'] },
  exportar: { rotulo: 'Baixar planilhas em Excel', menus: ['menu_resumo', 'menu_inscricoes', 'menu_vans', 'menu_consultar', 'menu_relatorios'] },
} as const satisfies Record<string, { rotulo: string; menus: Menu[] }>;
export type Acao = keyof typeof ACOES;

export const PERMISSOES: Record<Menu | Acao, string> = {
  ...MENUS,
  ...(Object.fromEntries(Object.entries(ACOES).map(([k, v]) => [k, v.rotulo])) as Record<Acao, string>),
};
export type Permissao = Menu | Acao;
export const TODAS_PERMISSOES = Object.keys(PERMISSOES) as Permissao[];

/** Perfis salvos antes da liberação por menu: cada permissão antiga vira os menus equivalentes. */
export const PERMISSOES_ANTIGAS: Record<string, Permissao[]> = {
  ver_inscricoes: ['menu_resumo', 'menu_inscricoes', 'menu_vans', 'menu_consultar', 'menu_visitas'],
  editar_inscricoes: ['editar_inscricoes', 'editar_vans'],
  gerenciar_eventos: ['menu_eventos'],
  gerenciar_listas: ['menu_listas'],
  gerenciar_formulario: ['menu_formulario'],
  gerenciar_aparencia: ['menu_identidade', 'menu_aparencia'],
  gerenciar_usuarios: ['menu_usuarios', 'menu_perfis'],
};

/** Lê a lista de permissões da planilha, convertendo as antigas. */
export function lerPermissoes(texto: string): Permissao[] {
  const r = new Set<Permissao>();
  const antigo = !/\bmenu_/.test(texto); // perfis novos sempre têm pelo menos um menu
  for (const p of texto.split(',').map((x) => x.trim())) {
    if (antigo && PERMISSOES_ANTIGAS[p]) PERMISSOES_ANTIGAS[p].forEach((x) => r.add(x));
    else if (p in PERMISSOES) r.add(p as Permissao);
  }
  return TODAS_PERMISSOES.filter((p) => r.has(p));
}

/** Campos da aparência que pertencem ao menu Identidade visual (o resto é do menu Aparência). */
export const CAMPOS_IDENTIDADE = [
  'cor_primaria', 'cor_secundaria', 'cor_fundo', 'cor_escura', 'fonte_titulos', 'fonte_texto', 'fonte_destaque',
  'elemento_capa', 'fundo_capa', 'elemento_painel', 'desfoque', 'inicio_faixa',
] as const;

export const PERFIL_ADMIN = 'Administrador';
export const PERFIL_VISUALIZADOR = 'Visualizador';

export const TIPOS_LISTA = {
  equipe: 'Equipes do Maanaim',
  habilidade: 'Habilidades',
  funcao_igreja: 'Funções na igreja',
  municipio_igreja: 'Municípios das igrejas',
  regiao: 'Regiões',
} as const;
export type TipoLista = keyof typeof TIPOS_LISTA;

export interface HorarioVan {
  hora: string; // ex.: 07:00
  chegada: string; // uma das CHEGADAS
}

export type ChaveChegada = keyof typeof CHEGADAS;

/** Voluntários de fora da região do evento, que não se inscrevem pelo app: números preenchidos no painel. */
export interface DemaisLocalidades {
  total: number;
  /** Previsão de quantos chegam em cada horário (mesmas opções da inscrição). */
  chegadas: Record<ChaveChegada, number>;
}

export const DEMAIS_VAZIO: DemaisLocalidades = {
  total: 0,
  chegadas: { sextaManha: 0, sextaTarde: 0, sextaNoite: 0, sabadoCedo: 0 },
};

/** Lê e limpa os números (da planilha ou do corpo da requisição). */
export function lerDemais(valor: unknown): DemaisLocalidades {
  let v: any = valor;
  if (typeof v === 'string') {
    try {
      v = v ? JSON.parse(v) : {};
    } catch {
      v = {};
    }
  }
  const n = (x: unknown) => Math.max(0, Math.min(100000, Math.floor(Number(x) || 0)));
  const chegadas = { ...DEMAIS_VAZIO.chegadas };
  for (const k of Object.keys(chegadas) as ChaveChegada[]) chegadas[k] = n(v?.chegadas?.[k]);
  return { total: n(v?.total), chegadas };
}

export interface Evento {
  id: string;
  nome: string;
  data: string; // AAAA-MM-DD (dia principal, sábado)
  local: string;
  regiao: string;
  situacao: 'Aberto' | 'Fechado';
  horarios_van: HorarioVan[];
  lugares_van: number;
  aviso_inscricao: string;
  aviso_volta: string;
  link_grupo: string;
  demais_localidades: DemaisLocalidades;
  criado_em: string;
}

export interface Aparencia {
  nome_app: string;
  subtitulo: string;
  logo: string; // data URL
  cor_primaria: string;
  cor_secundaria: string;
  cor_fundo: string;
  desfoque: number; // px
  texto_rodape: string;
  texto_lgpd: string;
  link_grupo_padrao: string;
  /** Identidade visual (menu "Identidade visual"). */
  cor_escura: string;
  fonte_titulos: string;
  fonte_texto: string;
  fonte_destaque: string;
  elemento_capa: string; // bancos | coluna | tijolos | nenhum
  fundo_capa: string; // degrade | tijolos | liso
  elemento_painel: string; // bancos | coluna | tijolos | nenhum
  /** Textos da tela inicial. Campo vazio = some da tela. */
  inicio_selo: string; // "{regiao}" vira a região do evento
  inicio_faixa: string; // 'Sim' | 'Não'
  inicio_requisitos_titulo: string;
  inicio_requisitos: string; // uma linha por item: "icone|texto"
  inicio_passos_titulo: string;
  inicio_passos: string; // uma linha por passo
  inicio_botao: string;
  inicio_botao_fechado: string;
  inicio_sem_evento_titulo: string;
  inicio_sem_evento_texto: string;
  inicio_fechado_titulo: string;
  inicio_fechado_texto: string;
  /** Ordem das seções e dos cards do Resumo, definida pelo Administrador (JSON de OrdemResumo). Vazio = ordem padrão. */
  resumo_ordem: string;
}

/** Ordem do Resumo: ids das seções e ids dos cards, na ordem escolhida. */
export interface OrdemResumo {
  secoes: string[];
  cards: string[];
}

export function lerOrdemResumo(texto: string | undefined): OrdemResumo {
  try {
    const o = JSON.parse(texto || '{}');
    const lista = (v: unknown) => (Array.isArray(v) ? v.filter((x) => typeof x === 'string' && /^[\w:-]{1,80}$/.test(x)).slice(0, 200) : []);
    return { secoes: lista(o?.secoes), cards: lista(o?.cards) };
  } catch {
    return { secoes: [], cards: [] };
  }
}

export const APARENCIA_PADRAO: Aparencia = {
  nome_app: 'Mutirão Maanaim',
  subtitulo: 'Inscrição de voluntários',
  logo: '',
  cor_primaria: '#003366',
  cor_secundaria: '#B41926',
  cor_fundo: '#F8F7F3',
  desfoque: 12,
  texto_rodape: 'Igreja Cristã Maranata • Maanaim',
  texto_lgpd:
    'Autorizo o uso dos meus dados somente para a organização deste mutirão. Os dados serão apagados alguns meses após o evento.',
  link_grupo_padrao: '',
  cor_escura: '#03223F',
  fonte_titulos: 'Lora',
  fonte_texto: 'Montserrat',
  fonte_destaque: 'Montserrat',
  elemento_capa: 'bancos',
  fundo_capa: 'degrade',
  elemento_painel: 'bancos',
  inicio_selo: 'Link oficial • voluntários {regiao}',
  inicio_faixa: 'Sim',
  inicio_requisitos_titulo: 'Quem pode participar',
  inicio_requisitos: 'idade|Ter 18 anos ou mais\nigreja|Estar ativo na sua igreja local\nescudo|Ter autorização do seu pastor',
  inicio_passos_titulo: 'Como funciona',
  inicio_passos:
    'Informe seu CPF e sua data de nascimento\nResponda às perguntas, uma tela de cada vez\nAguarde a confirmação no grupo de WhatsApp',
  inicio_botao: 'Fazer ou consultar inscrição',
  inicio_botao_fechado: 'Consultar minha inscrição',
  inicio_sem_evento_titulo: 'Nenhuma inscrição aberta no momento',
  inicio_sem_evento_texto: 'Quando um novo mutirão for anunciado, as inscrições aparecerão aqui.',
  inicio_fechado_titulo: 'Inscrições encerradas',
  inicio_fechado_texto: 'Se você já se inscreveu, ainda pode consultar a sua inscrição.',
  resumo_ordem: '',
};

export interface PontoEmbarque {
  municipio: string;
  nome: string;
  ativo: boolean;
}

export interface DadosPublicos {
  aparencia: Aparencia;
  eventos: Omit<Evento, 'criado_em'>[];
  listas: Record<TipoLista, string[]>;
  pontos: PontoEmbarque[];
  campos: CampoExtra[];
}

/** Campos que o voluntário preenche. */
export interface DadosInscricao {
  nome: string;
  sexo: string;
  whatsapp: string;
  cpf: string;
  nascimento: string;
  voluntario: string;
  equipe: string;
  igreja: string;
  municipio_igreja: string;
  pastor: string;
  celular_pastor: string;
  funcao_igreja: string;
  tipo_ida: string;
  horario_van_ida: string;
  municipio_embarque: string;
  ponto_embarque: string;
  chegada: string;
  volta_van: string;
  municipio_desembarque: string;
  habilidades: string[];
  outra_habilidade: string;
  aceite_lgpd: boolean;
  /** Respostas das perguntas extras, pela chave da pergunta. */
  extras: Record<string, ValorExtra>;
}

export const INSCRICAO_VAZIA: DadosInscricao = {
  nome: '',
  sexo: '',
  whatsapp: '',
  cpf: '',
  nascimento: '',
  voluntario: '',
  equipe: '',
  igreja: '',
  municipio_igreja: '',
  pastor: '',
  celular_pastor: '',
  funcao_igreja: '',
  tipo_ida: '',
  horario_van_ida: '',
  municipio_embarque: '',
  ponto_embarque: '',
  chegada: '',
  volta_van: '',
  municipio_desembarque: '',
  habilidades: [],
  outra_habilidade: '',
  aceite_lgpd: false,
  extras: {},
};

/** Uma inscrição como aparece no painel. */
export interface Inscricao extends Omit<DadosInscricao, 'habilidades' | 'aceite_lgpd' | 'extras'> {
  /** Respostas das perguntas extras ficam em colunas x_... */
  [chave: string]: string;
  id: string;
  evento_id: string;
  criado_em: string;
  atualizado_em: string;
  status: Status;
  dia_chegada: string;
  habilidades: string;
  aceite_lgpd: string;
  van_ida: string;
  van_volta: string;
  observacao_admin: string;
}

export interface UsuarioPublico {
  login: string;
  nome: string;
  perfil: string;
  ativo: boolean;
  trocar_senha: boolean;
  criado_em: string;
}

export interface Perfil {
  nome: string;
  permissoes: Permissao[];
  fixo: boolean;
}

export interface Sessao {
  login: string;
  nome: string;
  perfil: string;
  permissoes: Permissao[];
  trocar_senha: boolean;
  /** Acesso de emergência: só pode configurar a conexão com a planilha. */
  configuracao?: boolean;
}
