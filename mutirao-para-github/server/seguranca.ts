// Senhas, tokens assinados e cookies de sessão.

import { createHmac, randomBytes, scrypt as scryptCb, timingSafeEqual, randomInt } from 'node:crypto';
import { promisify } from 'node:util';

const scrypt = promisify(scryptCb) as (s: string, salt: Buffer, len: number, opt: object) => Promise<Buffer>;
const OPCOES_SCRYPT = { N: 16384, r: 8, p: 1, maxmem: 64 * 1024 * 1024 };

export async function gerarHashSenha(senha: string): Promise<string> {
  const sal = randomBytes(16);
  const hash = await scrypt(senha, sal, 64, OPCOES_SCRYPT);
  return `scrypt$${sal.toString('base64')}$${hash.toString('base64')}`;
}

export async function conferirSenha(senha: string, guardado: string): Promise<boolean> {
  const [alg, salB64, hashB64] = (guardado ?? '').split('$');
  if (alg !== 'scrypt' || !salB64 || !hashB64) {
    // Mesmo custo de tempo para não revelar se o usuário existe.
    await scrypt(senha, randomBytes(16), 64, OPCOES_SCRYPT);
    return false;
  }
  const esperado = Buffer.from(hashB64, 'base64');
  const obtido = await scrypt(senha, Buffer.from(salB64, 'base64'), esperado.length, OPCOES_SCRYPT);
  return timingSafeEqual(esperado, obtido);
}

/** Senha provisória fácil de ditar por telefone: 4 letras + 4 números, sem caracteres ambíguos. */
export function gerarSenhaProvisoria(): string {
  const letras = 'ABCDEFGHJKMNPQRSTUVWXYZ';
  let s = '';
  for (let i = 0; i < 4; i++) s += letras[randomInt(letras.length)];
  for (let i = 0; i < 4; i++) s += String(randomInt(10));
  return s;
}

function segredo(): string {
  const s = process.env.SESSION_SECRET;
  if (!s || s.length < 32) throw new Error('SESSION_SECRET ausente ou curto (mínimo 32 caracteres).');
  return s;
}

const b64url = (s: string | Buffer) => Buffer.from(s).toString('base64url');

export function assinar(dados: object, validadeSegundos: number): string {
  const corpo = b64url(JSON.stringify({ ...dados, exp: Math.floor(Date.now() / 1000) + validadeSegundos }));
  const assinatura = createHmac('sha256', segredo()).update(corpo).digest('base64url');
  return `${corpo}.${assinatura}`;
}

export function verificar<T>(token: string | undefined | null): (T & { exp: number }) | null {
  if (!token || !token.includes('.')) return null;
  const [corpo, assinatura] = token.split('.');
  const esperado = createHmac('sha256', segredo()).update(corpo).digest();
  const recebido = Buffer.from(assinatura ?? '', 'base64url');
  if (recebido.length !== esperado.length || !timingSafeEqual(recebido, esperado)) return null;
  try {
    const dados = JSON.parse(Buffer.from(corpo, 'base64url').toString('utf8'));
    if (typeof dados.exp !== 'number' || dados.exp < Date.now() / 1000) return null;
    return dados;
  } catch {
    return null;
  }
}

export const NOME_COOKIE = 'mm_sessao';
export const DURACAO_SESSAO = 8 * 60 * 60; // 8 horas

export function cookieSessao(token: string, seguro: boolean): string {
  return `${NOME_COOKIE}=${token}; Path=/api; HttpOnly; SameSite=Strict; Max-Age=${DURACAO_SESSAO}${seguro ? '; Secure' : ''}`;
}

export function cookieSair(seguro: boolean): string {
  return `${NOME_COOKIE}=; Path=/api; HttpOnly; SameSite=Strict; Max-Age=0${seguro ? '; Secure' : ''}`;
}

export function lerCookie(req: Request, nome: string): string | null {
  const cab = req.headers.get('cookie') ?? '';
  for (const parte of cab.split(';')) {
    const [k, ...v] = parte.trim().split('=');
    if (k === nome) return v.join('=');
  }
  return null;
}
