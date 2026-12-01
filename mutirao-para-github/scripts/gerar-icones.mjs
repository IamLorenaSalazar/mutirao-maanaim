// Gera os ícones PNG do app (tela inicial do celular) sem precisar de programas extras.
// Uso: node scripts/gerar-icones.mjs
import { deflateSync } from 'node:zlib';
import { writeFileSync, mkdirSync } from 'node:fs';

const AZUL = [0, 51, 102]; // #003366 (manual da ICM)
const VERMELHO = [180, 25, 38]; // #b41926

function crc32(buf) {
  let c, crc = 0xffffffff;
  for (let n = 0; n < buf.length; n++) {
    c = (crc ^ buf[n]) & 0xff;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    crc = (crc >>> 8) ^ c;
  }
  return (crc ^ 0xffffffff) >>> 0;
}
function bloco(tipo, dados) {
  const t = Buffer.from(tipo);
  const tam = Buffer.alloc(4); tam.writeUInt32BE(dados.length);
  const crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(Buffer.concat([t, dados])));
  return Buffer.concat([tam, t, dados, crc]);
}
function png(lado, pixel) {
  const linhas = Buffer.alloc((lado * 4 + 1) * lado);
  for (let y = 0; y < lado; y++) {
    linhas[y * (lado * 4 + 1)] = 0;
    for (let x = 0; x < lado; x++) {
      const [r, g, b, a] = pixel(x + 0.5, y + 0.5);
      const i = y * (lado * 4 + 1) + 1 + x * 4;
      linhas[i] = r; linhas[i + 1] = g; linhas[i + 2] = b; linhas[i + 3] = a;
    }
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(lado, 0); ihdr.writeUInt32BE(lado, 4);
  ihdr[8] = 8; ihdr[9] = 6; ihdr[10] = 0; ihdr[11] = 0; ihdr[12] = 0;
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    bloco('IHDR', ihdr), bloco('IDAT', deflateSync(linhas, { level: 9 })), bloco('IEND', Buffer.alloc(0)),
  ]);
}

const distSeg = (px, py, ax, ay, bx, by) => {
  const dx = bx - ax, dy = by - ay;
  const t = Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / (dx * dx + dy * dy)));
  return Math.hypot(px - (ax + t * dx), py - (ay + t * dy));
};

/** "M" branco sobre azul, com uma faixa vermelha embaixo. margem = área segura para ícones recortados. */
function desenhar(lado, margem) {
  const s = (v) => margem * lado + (v / 64) * lado * (1 - 2 * margem);
  const pontos = [[18, 44], [18, 18], [32, 34], [46, 18], [46, 44]].map(([x, y]) => [s(x), s(y)]);
  const espessura = (6.5 / 64) * lado * (1 - 2 * margem);
  return (x, y) => {
    let d = Infinity;
    for (let i = 0; i < pontos.length - 1; i++) d = Math.min(d, distSeg(x, y, ...pontos[i], ...pontos[i + 1]));
    const cobertura = Math.max(0, Math.min(1, espessura / 2 + 0.5 - d)); // borda suave
    const faixa = y > s(50) && y < s(54) && x > s(18) && x < s(46);
    const fundo = faixa ? VERMELHO : AZUL;
    return [
      Math.round(fundo[0] + (255 - fundo[0]) * cobertura),
      Math.round(fundo[1] + (255 - fundo[1]) * cobertura),
      Math.round(fundo[2] + (255 - fundo[2]) * cobertura),
      255,
    ];
  };
}

mkdirSync('public/icones', { recursive: true });
for (const [nome, lado, margem] of [
  ['icone-192.png', 192, 0.06],
  ['icone-512.png', 512, 0.06],
  ['icone-maskable-512.png', 512, 0.16],
  ['apple-touch-icon.png', 180, 0.08],
]) {
  writeFileSync(`public/icones/${nome}`, png(lado, desenhar(lado, margem)));
  console.log('gerado', nome);
}
