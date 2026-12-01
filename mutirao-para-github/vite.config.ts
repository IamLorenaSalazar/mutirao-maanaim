import { defineConfig, loadEnv, type Plugin } from 'vite';
import { resolve } from 'node:path';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

/** No computador, atende /api com o mesmo código que roda no Netlify. */
function apiLocal(): Plugin {
  return {
    name: 'api-local',
    configureServer(server) {
      server.middlewares.use(async (req, res, next) => {
        if (!req.url?.startsWith('/api/')) return next();
        try {
          const mod = await server.ssrLoadModule('/server/api.ts');
          const partes: Buffer[] = [];
          for await (const p of req) partes.push(p as Buffer);
          const cabecalhos = new Headers();
          for (const [k, v] of Object.entries(req.headers)) {
            if (typeof v === 'string') cabecalhos.set(k, v);
            else if (Array.isArray(v)) cabecalhos.set(k, v.join(', '));
          }
          const semCorpo = req.method === 'GET' || req.method === 'HEAD';
          const requisicao = new Request(`http://${req.headers.host}${req.url}`, {
            method: req.method,
            headers: cabecalhos,
            body: semCorpo ? undefined : Buffer.concat(partes),
          });
          const resposta: Response = await mod.tratarRequisicao(requisicao);
          res.statusCode = resposta.status;
          resposta.headers.forEach((v, k) => res.setHeader(k, v));
          res.end(Buffer.from(await resposta.arrayBuffer()));
        } catch (e) {
          next(e);
        }
      });
    },
  };
}

/**
 * No site só do painel, a raiz leva direto para /interno/.
 * (O arquivo _redirects é lido pelo Netlify junto com o netlify.toml.)
 */
function redirecionarRaizParaInterno(): Plugin {
  return {
    name: 'raiz-para-interno',
    apply: 'build',
    generateBundle() {
      this.emitFile({ type: 'asset', fileName: '_redirects', source: '/  /interno/  302\n' });
    },
  };
}

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '');
  for (const [k, v] of Object.entries(env)) if (process.env[k] === undefined) process.env[k] = v;

  // SITE_ALVO escolhe o que este site publica:
  //   publico -> só a inscrição (/)        interno -> só o painel (/interno/)
  //   vazio   -> as duas páginas no mesmo site (como antes)
  const alvo = (process.env.SITE_ALVO ?? '').trim();
  if (alvo && alvo !== 'publico' && alvo !== 'interno') {
    throw new Error(`SITE_ALVO inválido: "${alvo}". Use "publico", "interno" ou deixe vazio.`);
  }
  const paginas: Record<string, string> = {};
  if (alvo !== 'interno') paginas.inscricao = resolve(__dirname, 'index.html');
  if (alvo !== 'publico') paginas.interno = resolve(__dirname, 'interno/index.html');

  return {
    plugins: [react(), tailwindcss(), apiLocal(), ...(alvo === 'interno' ? [redirecionarRaizParaInterno()] : [])],
    server: { port: 5173 },
    build: { rollupOptions: { input: paginas } },
  };
});
