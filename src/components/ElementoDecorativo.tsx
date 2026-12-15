import { cx } from './ui';

const CLASSE: Record<string, string> = {
  bancos: 'faixa-banco',
  coluna: 'faixa-coluna',
  tijolos: 'faixa-tijolos',
};

/** Faixa decorativa da identidade visual (bancos, colunas ou tijolos). "nenhum" não mostra nada. */
export function ElementoDecorativo({ tipo, className }: { tipo: string | undefined; className?: string }) {
  const c = CLASSE[tipo ?? ''];
  return c ? <div className={cx(c, className)} aria-hidden /> : null;
}

/** Classe do fundo da capa conforme a escolha. */
export const classeFundoCapa = (fundo: string | undefined) =>
  fundo === 'tijolos' ? 'fundo-tijolos' : fundo === 'liso' ? 'bg-primaria' : 'bg-gradient-to-br from-primaria via-primaria to-escura';
