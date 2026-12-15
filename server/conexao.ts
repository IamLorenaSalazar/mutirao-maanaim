// Configuração da conexão com a planilha, feita pelo painel do administrador.
// Fica guardada fora da planilha (Netlify Blobs; no computador, em .data/conexao.json),
// com a chave privada criptografada com o SESSION_SECRET.

import { createCipheriv, createDecipheriv, createHash, randomBytes } from 'node:crypto';
import { promises as fs } from 'node:fs';
import path from 'node:path';
import { abrirLoja } from './lojas';

export interface Conexao {
  /** appsscript = script colado na planilha (URL /exec + token); conta_servico = Google Cloud. */
  metodo: 'appsscript' | 'conta_servico';
  /** URL do App da Web (só no método appsscript). */
  url: string;
  planilha_id: string;
  email: string;
  chave: string; // segredo em texto: chave privada ou token do script (só em memória, nunca vai para o navegador)
  atualizado_em: string;
  atualizado_por: string;
}

interface ConexaoGuardada {
  metodo?: 'appsscript' | 'conta_servico';
  url?: string;
  planilha_id: string;
  email: string;
  chave_cifrada: string;
  iv: string;
  tag: string;
  atualizado_em: string;
  atualizado_por: string;
}

const CHAVE_BLOB = 'conexao-planilha';
const arquivoLocal = () => path.resolve(process.cwd(), '.data', 'conexao.json');

function chaveCripto(): Buffer {
  const s = process.env.SESSION_SECRET;
  if (!s || s.length < 32) throw new Error('SESSION_SECRET ausente ou curto (mínimo 32 caracteres).');
  return createHash('sha256').update(`conexao-planilha:${s}`).digest();
}

function cifrar(texto: string) {
  const iv = randomBytes(12);
  const c = createCipheriv('aes-256-gcm', chaveCripto(), iv);
  const cifrado = Buffer.concat([c.update(texto, 'utf8'), c.final()]);
  return { chave_cifrada: cifrado.toString('base64'), iv: iv.toString('base64'), tag: c.getAuthTag().toString('base64') };
}

function decifrar(g: ConexaoGuardada): string {
  const d = createDecipheriv('aes-256-gcm', chaveCripto(), Buffer.from(g.iv, 'base64'));
  d.setAuthTag(Buffer.from(g.tag, 'base64'));
  return Buffer.concat([d.update(Buffer.from(g.chave_cifrada, 'base64')), d.final()]).toString('utf8');
}

/** Usa o Netlify Blobs quando roda no Netlify; no computador, um arquivo local. */
function lojaNetlify() {
  try {
    return abrirLoja('mutirao-config');
  } catch {
    return null;
  }
}

async function lerGuardada(): Promise<ConexaoGuardada | null> {
  const loja = lojaNetlify();
  if (loja) return ((await loja.get(CHAVE_BLOB, { type: 'json' })) as ConexaoGuardada | null) ?? null;
  try {
    return JSON.parse(await fs.readFile(arquivoLocal(), 'utf8'));
  } catch {
    return null;
  }
}

async function gravarGuardada(g: ConexaoGuardada) {
  const loja = lojaNetlify();
  if (loja) {
    await loja.setJSON(CHAVE_BLOB, g);
    return;
  }
  await fs.mkdir(path.dirname(arquivoLocal()), { recursive: true });
  await fs.writeFile(arquivoLocal(), JSON.stringify(g, null, 1));
}

let cache: { ate: number; valor: Conexao | null } | null = null;

/** Conexão salva pelo painel (ou null). Fica em memória por 30 segundos. */
export async function lerConexao(): Promise<Conexao | null> {
  if (cache && cache.ate > Date.now()) return cache.valor;
  const g = await lerGuardada();
  let valor: Conexao | null = null;
  const completa = g && g.chave_cifrada && (g.metodo === 'appsscript' ? g.url : g.planilha_id && g.email);
  if (g && completa) {
    try {
      valor = {
        metodo: g.metodo === 'appsscript' ? 'appsscript' : 'conta_servico',
        url: g.url ?? '',
        planilha_id: g.planilha_id ?? '',
        email: g.email ?? '',
        chave: decifrar(g),
        atualizado_em: g.atualizado_em,
        atualizado_por: g.atualizado_por,
      };
    } catch {
      // SESSION_SECRET mudou: a chave salva não pode mais ser lida. Precisa configurar de novo.
      console.error('Não foi possível ler a chave da planilha salva (o SESSION_SECRET mudou?).');
      valor = null;
    }
  }
  cache = { ate: Date.now() + 30_000, valor };
  return valor;
}

export async function salvarConexao(c: Omit<Conexao, 'atualizado_em'> & { atualizado_em?: string }) {
  await gravarGuardada({
    metodo: c.metodo,
    url: c.url,
    planilha_id: c.planilha_id,
    email: c.email,
    ...cifrar(c.chave),
    atualizado_em: c.atualizado_em ?? new Date().toISOString(),
    atualizado_por: c.atualizado_por,
  });
  cache = null;
}

/** Aceita a chave colada com "\n" literais (como vem no JSON) ou com quebras de linha de verdade. */
export function normalizarChave(chave: string): string {
  return chave.replace(/\\n/g, '\n').replace(/\r/g, '').trim() + '\n';
}

export const chaveParece = (chave: string) => /-----BEGIN PRIVATE KEY-----[\s\S]+-----END PRIVATE KEY-----/.test(chave);
