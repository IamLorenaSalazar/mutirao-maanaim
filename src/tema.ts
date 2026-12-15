import { APARENCIA_PADRAO, type Aparencia } from '../shared/tipos';
import { FONTES } from '../shared/identidade';

/** Carrega a fonte da Google Fonts só quando ela for usada. */
export function carregarFonte(nome: string) {
  const f = FONTES[nome];
  if (!f) return;
  const id = `fonte-${nome.replace(/\W+/g, '-')}`;
  if (document.getElementById(id)) return;
  const link = document.createElement('link');
  link.id = id;
  link.rel = 'stylesheet';
  link.href = `https://fonts.googleapis.com/css2?family=${f.google}&display=swap`;
  document.head.appendChild(link);
}

const pilha = (nome: string, padrao: string) => FONTES[nome]?.pilha ?? FONTES[padrao].pilha;

export function aplicarTema(a: Aparencia, sufixoTitulo = '') {
  const raiz = document.documentElement.style;
  raiz.setProperty('--cor-primaria', a.cor_primaria);
  raiz.setProperty('--cor-secundaria', a.cor_secundaria);
  raiz.setProperty('--cor-fundo', a.cor_fundo);
  raiz.setProperty('--cor-escura', a.cor_escura || APARENCIA_PADRAO.cor_escura);
  raiz.setProperty('--desfoque', `${a.desfoque}px`);
  const fontes = {
    '--fonte-texto': [a.fonte_texto, 'Montserrat'],
    '--fonte-titulos': [a.fonte_titulos, 'Lora'],
    '--fonte-destaque': [a.fonte_destaque, 'Montserrat'],
  } as const;
  for (const [variavel, [nome, padrao]] of Object.entries(fontes)) {
    carregarFonte(nome || padrao);
    raiz.setProperty(variavel, pilha(nome, padrao));
  }
  document.title = a.nome_app + sufixoTitulo;
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', a.cor_primaria);
}
