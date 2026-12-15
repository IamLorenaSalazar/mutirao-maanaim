// Perguntas extras que a organização cria pelo painel (fase 2).

import { erroCelular, lerDataBR, somenteDigitos } from './validacao';

export const TIPOS_CAMPO = {
  texto: 'Texto curto',
  texto_longo: 'Texto longo',
  numero: 'Número',
  sim_nao: 'Sim ou Não',
  escolha: 'Escolher uma opção',
  multipla: 'Escolher várias opções',
  data: 'Data',
  telefone: 'Telefone',
} as const;
export type TipoCampo = keyof typeof TIPOS_CAMPO;

export const LOCAIS_CAMPO = {
  dados: 'Passo "Seus dados"',
  voluntariado: 'Passo "Voluntariado"',
  igreja: 'Passo "Sua igreja"',
  ida: 'Passo "Ida"',
  volta: 'Passo "Volta"',
  habilidades: 'Passo "Habilidades"',
  extra: 'Passo próprio "Mais informações"',
} as const;
export type LocalCampo = keyof typeof LOCAIS_CAMPO;

export interface CampoExtra {
  id: string;
  /** Nome da coluna na planilha. Criado uma vez e nunca muda. */
  chave: string;
  /** Vazio = vale para todos os eventos. */
  evento_id: string;
  local: LocalCampo;
  rotulo: string;
  ajuda: string;
  tipo: TipoCampo;
  opcoes: string[];
  obrigatorio: boolean;
  ativo: boolean;
  ordem: number;
}

export type ValorExtra = string | string[];

export const tipoComOpcoes = (t: TipoCampo) => t === 'escolha' || t === 'multipla';

export function camposDoEvento(campos: CampoExtra[], eventoId: string | undefined): CampoExtra[] {
  return campos
    .filter((c) => c.ativo && (!c.evento_id || c.evento_id === eventoId))
    .sort((a, b) => a.ordem - b.ordem);
}

const vazio = (v: ValorExtra | undefined) => (Array.isArray(v) ? v.length === 0 : !(v ?? '').toString().trim());

/** Mensagem de erro da resposta, ou '' se estiver tudo certo. */
export function erroCampoExtra(c: CampoExtra, v: ValorExtra | undefined): string {
  if (vazio(v)) return c.obrigatorio ? (tipoComOpcoes(c.tipo) || c.tipo === 'sim_nao' ? 'Escolha uma opção' : 'Responda esta pergunta') : '';
  const texto = Array.isArray(v) ? '' : String(v).trim();
  switch (c.tipo) {
    case 'texto':
      return texto.length > 200 ? 'Resposta longa demais (até 200 letras)' : '';
    case 'texto_longo':
      return texto.length > 1000 ? 'Resposta longa demais (até 1000 letras)' : '';
    case 'numero':
      return /^-?\d+([.,]\d+)?$/.test(texto) ? '' : 'Use só números';
    case 'sim_nao':
      return texto === 'Sim' || texto === 'Não' ? '' : 'Escolha Sim ou Não';
    case 'escolha':
      return c.opcoes.includes(texto) ? '' : 'Escolha uma das opções';
    case 'multipla':
      return Array.isArray(v) && v.every((x) => c.opcoes.includes(x)) ? '' : 'Escolha entre as opções';
    case 'data':
      return lerDataBR(texto) ? '' : 'Data inválida. Use dia/mês/ano';
    case 'telefone':
      return erroCelular(texto, c.obrigatorio);
    default:
      return '';
  }
}

/** Como a resposta fica gravada na planilha. */
export function valorParaPlanilha(c: CampoExtra, v: ValorExtra | undefined): string {
  if (Array.isArray(v)) return c.opcoes.filter((o) => v.includes(o)).join(', ');
  const t = (v ?? '').toString().replace(/\s+/g, ' ').trim();
  return c.tipo === 'texto' ? t.toUpperCase() : c.tipo === 'telefone' && !somenteDigitos(t) ? '' : t;
}

/** Converte o que está na planilha de volta para o formulário. */
export function valorDaPlanilha(c: CampoExtra, s: string | undefined): ValorExtra {
  if (c.tipo === 'multipla') return (s ?? '').split(',').map((x) => x.trim()).filter((x) => c.opcoes.includes(x));
  return s ?? '';
}

/** Gera o nome da coluna a partir da pergunta: "Tamanho da camiseta" -> "x_tamanho_da_camiseta". */
export function gerarChave(rotulo: string, existentes: string[]): string {
  const base =
    'x_' +
    (rotulo
      .normalize('NFD')
      .replace(/[̀-ͯ]/g, '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '_')
      .replace(/^_+|_+$/g, '')
      .slice(0, 30) || 'pergunta');
  let chave = base;
  for (let n = 2; existentes.includes(chave); n++) chave = `${base}_${n}`;
  return chave;
}
