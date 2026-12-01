// Comunicação com o servidor, com tempo limite e novas tentativas.

export class ErroApi extends Error {
  constructor(
    mensagem: string,
    public status: number,
    public campos: Record<string, string> = {},
  ) {
    super(mensagem);
  }
}

const SEM_CONEXAO = 'Sem conexão com a internet. Verifique e toque para tentar de novo.';

async function umaChamada<T>(metodo: string, caminho: string, corpo?: unknown): Promise<T> {
  const controle = new AbortController();
  const limite = setTimeout(() => controle.abort(), 25_000);
  let resp: Response;
  try {
    resp = await fetch(`/api${caminho}`, {
      method: metodo,
      credentials: 'same-origin',
      headers: corpo !== undefined ? { 'Content-Type': 'application/json' } : undefined,
      body: corpo !== undefined ? JSON.stringify(corpo) : undefined,
      signal: controle.signal,
    });
  } catch {
    throw new ErroApi(SEM_CONEXAO, 0);
  } finally {
    clearTimeout(limite);
  }
  let dados: any = null;
  try {
    dados = await resp.json();
  } catch {
    dados = null;
  }
  if (!resp.ok) {
    throw new ErroApi(dados?.erro ?? 'Não foi possível concluir agora. Tente de novo.', resp.status, dados?.campos ?? {});
  }
  return dados as T;
}

/**
 * Faz a chamada e repete automaticamente quando a falha é de conexão ou do servidor.
 * Só use repetir=true em operações que podem ser repetidas sem efeito duplicado.
 */
export async function chamar<T>(
  metodo: string,
  caminho: string,
  corpo?: unknown,
  repetir = metodo === 'GET',
  opcoes: { tentativas?: number; aoAguardar?: (tentativa: number) => void } = {},
): Promise<T> {
  const tentativas = repetir ? opcoes.tentativas ?? 3 : 1;
  for (let i = 0; ; i++) {
    try {
      return await umaChamada<T>(metodo, caminho, corpo);
    } catch (e) {
      const temporario = e instanceof ErroApi && (e.status === 0 || e.status >= 500 || e.status === 429);
      if (!temporario || i >= tentativas - 1) throw e;
      opcoes.aoAguardar?.(i + 1);
      // Espera crescente com um pouco de sorteio, para muitas pessoas não tentarem no mesmo instante.
      const espera = Math.min(1000 * 2 ** i, 6000) + Math.random() * 1000;
      await new Promise((r) => setTimeout(r, espera));
    }
  }
}

export const mensagemDe = (e: unknown) => (e instanceof ErroApi ? e.message : 'Algo deu errado. Tente de novo.');

/** localStorage que nunca derruba a tela (modo anônimo, armazenamento cheio etc.). */
export const guardado = {
  ler<T>(chave: string): T | null {
    try {
      const v = localStorage.getItem(chave);
      return v ? (JSON.parse(v) as T) : null;
    } catch {
      return null;
    }
  },
  gravar(chave: string, valor: unknown) {
    try {
      localStorage.setItem(chave, JSON.stringify(valor));
    } catch {
      /* sem armazenamento: segue sem rascunho */
    }
  },
  apagar(chave: string) {
    try {
      localStorage.removeItem(chave);
    } catch {
      /* ignora */
    }
  },
};
