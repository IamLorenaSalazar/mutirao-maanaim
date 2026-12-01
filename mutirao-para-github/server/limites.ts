// Limites de tentativas (anti-robô e anti-adivinhação), valendo para todas as cópias do servidor.
// Guarda só um resumo do IP/CPF (hash com o SESSION_SECRET): nunca o IP ou o CPF em texto.

import { createHash } from 'node:crypto';
import { abrirLoja } from './lojas';

interface Contador {
  n: number;
  ate: number; // fim da janela (ms)
}

interface LojaLimites {
  ler(chave: string): Promise<Contador | null>;
  gravar(chave: string, c: Contador): Promise<void>;
}

function lojaNetlify(): LojaLimites | null {
  let loja;
  try {
    loja = abrirLoja('mutirao-limites');
  } catch {
    return null;
  }
  return {
    ler: async (chave) => ((await loja.get(chave, { type: 'json' })) as Contador | null) ?? null,
    gravar: async (chave, c) => {
      await loja.setJSON(chave, c);
    },
  };
}

/** No computador: em memória (compartilhada entre as cópias carregadas no mesmo processo). */
function lojaMemoria(): LojaLimites {
  const g = globalThis as unknown as { __mmLimites?: Map<string, Contador> };
  const mapa = (g.__mmLimites ??= new Map());
  return {
    ler: async (chave) => mapa.get(chave) ?? null,
    gravar: async (chave, c) => {
      mapa.set(chave, c);
    },
  };
}

let loja: LojaLimites | null = null;
const lojaAtual = () => (loja ??= lojaNetlify() ?? lojaMemoria());

const resumo = (valor: string) =>
  createHash('sha256').update(`${process.env.SESSION_SECRET ?? ''}|${valor}`).digest('base64url').slice(0, 32);

/** IP de quem chamou (Netlify informa no cabeçalho). */
export function ipDe(req: Request): string {
  return (
    req.headers.get('x-nf-client-connection-ip') ||
    (req.headers.get('x-forwarded-for') ?? '').split(',')[0].trim() ||
    'desconhecido'
  );
}

/**
 * Conta mais uma tentativa e diz se passou do limite.
 * Em caso de falha do armazenamento, não bloqueia ninguém (melhor deixar passar do que travar a inscrição).
 */
export async function contar(tipo: string, valor: string, max: number, janelaMs: number): Promise<{ bloqueado: boolean; n: number }> {
  const chave = `${tipo}-${resumo(valor)}`;
  try {
    const agora = Date.now();
    const atual = await lojaAtual().ler(chave);
    const c: Contador = atual && atual.ate > agora ? { n: atual.n + 1, ate: atual.ate } : { n: 1, ate: agora + janelaMs };
    await lojaAtual().gravar(chave, c);
    return { bloqueado: c.n > max, n: c.n };
  } catch {
    return { bloqueado: false, n: 0 };
  }
}

/** Só consulta, sem contar (para checar antes de uma operação cara). */
export async function passouDoLimite(tipo: string, valor: string, max: number): Promise<boolean> {
  try {
    const atual = await lojaAtual().ler(`${tipo}-${resumo(valor)}`);
    return !!atual && atual.ate > Date.now() && atual.n >= max;
  } catch {
    return false;
  }
}
