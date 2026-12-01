// Catálogo da identidade visual (manual de mídias da ICM): cores, fontes e elementos.

export const PALETA = [
  { hex: '#F8F7F3', nome: 'Off-white' },
  { hex: '#F5F5F5', nome: 'Cinza claro' },
  { hex: '#8B0000', nome: 'Vinho' },
  { hex: '#B41926', nome: 'Vermelho' },
  { hex: '#03223F', nome: 'Azul-noite' },
  { hex: '#003366', nome: 'Azul' },
] as const;

/** Papéis das cores no app (quais campos da Aparência usam a paleta). */
export const PAPEIS_COR = {
  cor_primaria: { nome: 'Cor principal', uso: 'Barras do topo, botões, capa da inscrição e itens selecionados' },
  cor_secundaria: { nome: 'Cor de destaque', uso: 'Números dos passos, selo "Organização" e detalhes' },
  cor_escura: { nome: 'Cor escura (degradê)', uso: 'Final do degradê da capa e das barras do topo' },
  cor_fundo: { nome: 'Cor de fundo', uso: 'Fundo das telas e do painel' },
} as const;
export type PapelCor = keyof typeof PAPEIS_COR;

export interface Fonte {
  nome: string;
  /** Parâmetro da Google Fonts (família e pesos). */
  google: string;
  pilha: string;
  tipo: 'sem serifa' | 'serifada' | 'condensada' | 'assinatura' | 'decorativa';
  /** De onde vem: fonte do manual, ou parecida com uma do manual que não é livre para sites. */
  origem: string;
  /** Pode ser usada em textos longos? */
  leitura: boolean;
}

export const FONTES: Record<string, Fonte> = {
  Montserrat: { nome: 'Montserrat', google: 'Montserrat:wght@400;500;600;700;800', pilha: '"Montserrat", system-ui, sans-serif', tipo: 'sem serifa', origem: 'Do manual (também substitui a Gotham)', leitura: true },
  Lora: { nome: 'Lora', google: 'Lora:wght@500;600;700', pilha: '"Lora", Georgia, serif', tipo: 'serifada', origem: 'Do manual', leitura: true },
  'League Gothic': { nome: 'League Gothic', google: 'League+Gothic', pilha: '"League Gothic", "Arial Narrow", sans-serif', tipo: 'condensada', origem: 'Do manual', leitura: false },
  'Kaushan Script': { nome: 'Kaushan Script', google: 'Kaushan+Script', pilha: '"Kaushan Script", cursive', tipo: 'assinatura', origem: 'Semelhante à Rather', leitura: false },
  Yellowtail: { nome: 'Yellowtail', google: 'Yellowtail', pilha: '"Yellowtail", cursive', tipo: 'assinatura', origem: 'Semelhante à Raph', leitura: false },
  'Luckiest Guy': { nome: 'Luckiest Guy', google: 'Luckiest+Guy', pilha: '"Luckiest Guy", system-ui, sans-serif', tipo: 'decorativa', origem: 'Semelhante à Kids Zone', leitura: false },
};

export const PAPEIS_FONTE = {
  fonte_titulos: { nome: 'Títulos', uso: 'Nome do evento, títulos das telas e das seções' },
  fonte_texto: { nome: 'Texto', uso: 'Textos, campos, botões e menus' },
  fonte_destaque: { nome: 'Destaque', uso: 'Selo da capa e números grandes do resumo' },
} as const;
export type PapelFonte = keyof typeof PAPEIS_FONTE;

export const ELEMENTOS = {
  bancos: { nome: 'Bancos', descricao: 'Faixa de madeira com losangos vazados' },
  coluna: { nome: 'Colunas', descricao: 'Madeira escura com recortes, como as colunas' },
  tijolos: { nome: 'Tijolos da fachada', descricao: 'Faixa de tijolos aparentes' },
  nenhum: { nome: 'Nenhum', descricao: 'Sem elemento decorativo' },
} as const;
export type Elemento = keyof typeof ELEMENTOS;

export const FUNDOS_CAPA = {
  degrade: { nome: 'Degradê', descricao: 'Da cor principal para a cor escura' },
  tijolos: { nome: 'Tijolos', descricao: 'Degradê com a textura da fachada por trás' },
  liso: { nome: 'Liso', descricao: 'Só a cor principal' },
} as const;
export type FundoCapa = keyof typeof FUNDOS_CAPA;

export const fonteValida = (nome: string, papel: PapelFonte) => {
  const f = FONTES[nome];
  return !!f && (papel !== 'fonte_texto' || f.leitura);
};
