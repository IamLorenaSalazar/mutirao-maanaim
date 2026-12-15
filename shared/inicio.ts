// Itens editáveis da tela inicial (listas guardadas como texto, uma linha por item).

export const ICONES_REQUISITO = {
  idade: 'Idade',
  igreja: 'Igreja',
  escudo: 'Autorização',
  coracao: 'Coração',
  pessoas: 'Pessoas',
  livro: 'Bíblia / estudo',
  ferramenta: 'Ferramenta',
  camisa: 'Roupa',
  calendario: 'Data',
  relogio: 'Horário',
  check: 'Confirmação',
  alerta: 'Atenção',
} as const;
export type IconeRequisito = keyof typeof ICONES_REQUISITO;

export interface Requisito {
  icone: IconeRequisito;
  texto: string;
}

const linhas = (t: string) => (t ?? '').split('\n').map((l) => l.trim()).filter(Boolean);

export function lerRequisitos(t: string): Requisito[] {
  return linhas(t).map((l) => {
    const [ic, ...resto] = l.split('|');
    const icone = (ic in ICONES_REQUISITO ? ic : 'check') as IconeRequisito;
    const texto = (ic in ICONES_REQUISITO ? resto.join('|') : l).trim();
    return { icone, texto };
  }).filter((r) => r.texto);
}

export const juntarRequisitos = (itens: Requisito[]) =>
  itens.filter((r) => r.texto.trim()).map((r) => `${r.icone}|${r.texto.replace(/[\n|]/g, ' ').trim()}`).join('\n');

export const lerPassos = (t: string) => linhas(t);
export const juntarPassos = (itens: string[]) => itens.map((p) => p.replace(/\n/g, ' ').trim()).filter(Boolean).join('\n');

/** Selo acima do nome do evento. "{regiao}" vira a região; sem região, some o trecho que dependia dela. */
export function textoSelo(modelo: string, regiao: string): string {
  if (!modelo?.trim()) return '';
  if (!regiao && modelo.includes('{regiao}')) {
    return modelo.replace(/\s*[•·\-–—:]?\s*[^•·\-–—:]*\{regiao\}.*$/, '').trim();
  }
  return modelo.replace(/\{regiao\}/g, regiao).trim();
}
