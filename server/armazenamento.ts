// Camada de dados: cada aba da planilha é uma "tabela" com cabeçalho na linha 1.
// Em produção usa o Google Sheets; no computador (DATA_BACKEND=local) usa um arquivo JSON.

import { createSign } from 'node:crypto';
import { promises as fs } from 'node:fs';
import path from 'node:path';

export type Linha = Record<string, string> & { _linha?: string };

export const ABAS = {
  Inscricoes: [
    'id', 'evento_id', 'criado_em', 'atualizado_em', 'status',
    'nome', 'sexo', 'whatsapp', 'cpf', 'nascimento',
    'voluntario', 'equipe',
    'igreja', 'municipio_igreja', 'pastor', 'celular_pastor', 'funcao_igreja',
    'tipo_ida', 'horario_van_ida', 'municipio_embarque', 'ponto_embarque',
    'chegada', 'dia_chegada',
    'volta_van', 'municipio_desembarque',
    'habilidades', 'outra_habilidade', 'aceite_lgpd',
    'van_ida', 'van_volta', 'observacao_admin',
  ],
  Eventos: [
    'id', 'nome', 'data', 'local', 'regiao', 'situacao', 'horarios_van', 'lugares_van',
    'aviso_inscricao', 'aviso_volta', 'link_grupo', 'criado_em', 'demais_localidades',
  ],
  Usuarios: [
    'login', 'cpf', 'nome', 'perfil', 'senha_hash', 'trocar_senha', 'tentativas', 'bloqueado_ate',
    'versao_sessao', 'ativo', 'criado_em',
  ],
  Perfis: ['nome', 'permissoes'],
  Listas: ['tipo', 'valor', 'ordem'],
  Pontos: ['municipio', 'nome', 'ativo'],
  Config: ['chave', 'valor'],
  Campos: ['id', 'chave', 'evento_id', 'local', 'rotulo', 'ajuda', 'tipo', 'opcoes', 'obrigatorio', 'ativo', 'ordem'],
} as const;

export type NomeAba = keyof typeof ABAS;

export interface Armazenamento {
  ler(aba: NomeAba): Promise<Linha[]>;
  /** Lê ignorando o cache. Use antes de gravar por número de linha. */
  lerFresco(aba: NomeAba): Promise<Linha[]>;
  lerVarias(abas: NomeAba[]): Promise<Record<string, Linha[]>>;
  adicionar(aba: NomeAba, linhas: Record<string, string>[]): Promise<void>;
  atualizar(aba: NomeAba, numeroLinha: number, linha: Record<string, string>): Promise<void>;
  atualizarVarias(aba: NomeAba, itens: { numeroLinha: number; linha: Record<string, string> }[]): Promise<void>;
  substituirTudo(aba: NomeAba, linhas: Record<string, string>[]): Promise<void>;
  /** Acrescenta colunas no fim da aba, se ainda não existirem (perguntas extras). */
  garantirColunas(aba: NomeAba, colunas: string[]): Promise<void>;
  /**
   * Grava a linha só se nenhuma outra bater com as regras (verificação e gravação juntas).
   * Ex.: não gravar duas inscrições ativas do mesmo CPF no mesmo evento.
   */
  adicionarUnico(aba: NomeAba, linha: Record<string, string>, regras: RegraUnica[]): Promise<ResultadoUnico>;
}

export interface RegraUnica {
  colunas: string[];
  exceto?: { coluna: string; valor: string };
}
export type ResultadoUnico = { ok: true } | { ok: false; regra: number; existente: Record<string, string> };

/** Confere as regras numa lista já lida (usado quando o armazenamento não faz isso sozinho). */
function conferirRegras(linhas: Linha[], linha: Record<string, string>, regras: RegraUnica[]): ResultadoUnico {
  for (let r = 0; r < regras.length; r++) {
    const { colunas, exceto } = regras[r];
    const achada = linhas.find(
      (l) => colunas.every((c) => (l[c] ?? '') === (linha[c] ?? '')) && !(exceto && (l[exceto.coluna] ?? '') === exceto.valor),
    );
    if (achada) {
      const { _linha, ...existente } = achada;
      return { ok: false, regra: r, existente };
    }
  }
  return { ok: true };
}

const paraArray = (aba: NomeAba, cabecalho: string[], linha: Record<string, string>) =>
  cabecalho.map((c) => (linha[c] ?? '').toString());

/** Acrescenta ao cabeçalho as chaves novas (ex.: perguntas extras x_...). */
function incluirColunas(cab: string[], linhas: Record<string, string>[]) {
  for (const l of linhas) for (const k of Object.keys(l)) if (k !== '_linha' && !cab.includes(k)) cab.push(k);
}

function linhasDeValores(valores: string[][]): Linha[] {
  const [cabecalho = [], ...resto] = valores;
  return resto
    .map((v, i) => {
      const obj: Linha = { _linha: String(i + 2) };
      cabecalho.forEach((c, j) => (obj[c] = (v[j] ?? '').toString()));
      return obj;
    })
    .filter((l) => Object.entries(l).some(([k, v]) => k !== '_linha' && v !== ''));
}

// ---------------------------------------------------------------------------
// Arquivo local (para testes no computador)
// ---------------------------------------------------------------------------

class ArmazenamentoLocal implements Armazenamento {
  private arquivo = path.resolve(process.cwd(), '.data', 'planilha.json');
  private fila: Promise<unknown> = Promise.resolve();

  private async carregar(): Promise<Record<string, string[][]>> {
    try {
      return JSON.parse(await fs.readFile(this.arquivo, 'utf8'));
    } catch {
      return {};
    }
  }
  private async salvar(dados: Record<string, string[][]>) {
    await fs.mkdir(path.dirname(this.arquivo), { recursive: true });
    const tmp = this.arquivo + '.tmp';
    await fs.writeFile(tmp, JSON.stringify(dados, null, 1));
    await fs.rename(tmp, this.arquivo);
  }
  private emFila<T>(fn: () => Promise<T>): Promise<T> {
    const p = this.fila.then(fn, fn);
    this.fila = p.catch(() => undefined);
    return p;
  }
  private garantirAba(dados: Record<string, string[][]>, aba: NomeAba) {
    if (!dados[aba]) dados[aba] = [[...ABAS[aba]]];
    const cab = dados[aba][0];
    for (const c of ABAS[aba]) if (!cab.includes(c)) cab.push(c);
    return cab;
  }

  lerFresco(aba: NomeAba) {
    return this.ler(aba);
  }
  garantirColunas(aba: NomeAba, colunas: string[]) {
    return this.emFila(async () => {
      const dados = await this.carregar();
      const cab = this.garantirAba(dados, aba);
      let mudou = false;
      for (const c of colunas) if (!cab.includes(c)) { cab.push(c); mudou = true; }
      if (mudou) await this.salvar(dados);
    });
  }
  adicionarUnico(aba: NomeAba, linha: Record<string, string>, regras: RegraUnica[]) {
    return this.emFila(async () => {
      const dados = await this.carregar();
      const cab = this.garantirAba(dados, aba);
      const r = conferirRegras(linhasDeValores(dados[aba]), linha, regras);
      if (!r.ok) return r;
      incluirColunas(cab, [linha]);
      dados[aba].push(paraArray(aba, cab, linha));
      await this.salvar(dados);
      return r;
    });
  }
  async ler(aba: NomeAba) {
    return (await this.lerVarias([aba]))[aba];
  }
  lerVarias(abas: NomeAba[]) {
    return this.emFila(async () => {
      const dados = await this.carregar();
      const r: Record<string, Linha[]> = {};
      for (const a of abas) {
        this.garantirAba(dados, a);
        r[a] = linhasDeValores(dados[a]);
      }
      return r;
    });
  }
  adicionar(aba: NomeAba, linhas: Record<string, string>[]) {
    return this.emFila(async () => {
      const dados = await this.carregar();
      const cab = this.garantirAba(dados, aba);
      incluirColunas(cab, linhas);
      for (const l of linhas) dados[aba].push(paraArray(aba, cab, l));
      await this.salvar(dados);
    });
  }
  atualizar(aba: NomeAba, numeroLinha: number, linha: Record<string, string>) {
    return this.emFila(async () => {
      const dados = await this.carregar();
      const cab = this.garantirAba(dados, aba);
      incluirColunas(cab, [linha]);
      dados[aba][numeroLinha - 1] = paraArray(aba, cab, linha);
      await this.salvar(dados);
    });
  }
  atualizarVarias(aba: NomeAba, itens: { numeroLinha: number; linha: Record<string, string> }[]) {
    return this.emFila(async () => {
      const dados = await this.carregar();
      const cab = this.garantirAba(dados, aba);
      incluirColunas(cab, itens.map((i) => i.linha));
      for (const { numeroLinha, linha } of itens) dados[aba][numeroLinha - 1] = paraArray(aba, cab, linha);
      await this.salvar(dados);
    });
  }
  substituirTudo(aba: NomeAba, linhas: Record<string, string>[]) {
    return this.emFila(async () => {
      const dados = await this.carregar();
      const cab = this.garantirAba(dados, aba);
      incluirColunas(cab, linhas);
      dados[aba] = [cab, ...linhas.map((l) => paraArray(aba, cab, l))];
      await this.salvar(dados);
    });
  }
}

// ---------------------------------------------------------------------------
// Google Sheets (produção)
// ---------------------------------------------------------------------------

const b64url = (b: Buffer | string) =>
  Buffer.from(b).toString('base64').replace(/=+$/, '').replace(/\+/g, '-').replace(/\//g, '_');

class ArmazenamentoGoogle implements Armazenamento {
  private token: { valor: string; expira: number } | null = null;
  private cabecalhos: Record<string, string[]> = {};
  private preparado: Promise<void> | null = null;

  constructor(
    private planilhaId: string,
    private email: string,
    private chavePrivada: string,
  ) {}

  private async obterToken(): Promise<string> {
    if (this.token && this.token.expira > Date.now() + 60_000) return this.token.valor;
    const agora = Math.floor(Date.now() / 1000);
    const cabecalho = b64url(JSON.stringify({ alg: 'RS256', typ: 'JWT' }));
    const corpo = b64url(
      JSON.stringify({
        iss: this.email,
        scope: 'https://www.googleapis.com/auth/spreadsheets',
        aud: 'https://oauth2.googleapis.com/token',
        iat: agora,
        exp: agora + 3600,
      }),
    );
    let assinatura: Buffer;
    try {
      assinatura = createSign('RSA-SHA256').update(`${cabecalho}.${corpo}`).sign(this.chavePrivada);
    } catch {
      throw new ErroConexao('A chave privada não é válida. Envie de novo o arquivo JSON baixado do Google Cloud.');
    }
    const resp = await fetch('https://oauth2.googleapis.com/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer',
        assertion: `${cabecalho}.${corpo}.${b64url(assinatura)}`,
      }),
    });
    if (!resp.ok) {
      const texto = await resp.text();
      console.error('Falha ao autenticar no Google', resp.status, texto.slice(0, 300));
      throw new ErroConexao(
        texto.includes('invalid_grant') || texto.includes('invalid_client')
          ? 'O Google não aceitou a chave. Confira se o e-mail e a chave são do mesmo arquivo JSON e se a chave não foi apagada.'
          : `O Google recusou o acesso (${resp.status}). Tente de novo em alguns minutos.`,
      );
    }
    const json = (await resp.json()) as { access_token: string; expires_in: number };
    this.token = { valor: json.access_token, expira: Date.now() + json.expires_in * 1000 };
    return json.access_token;
  }

  /** Chamada à API com novas tentativas quando o Google pede para esperar (429/5xx). */
  private async api(caminho: string, init: RequestInit = {}): Promise<any> {
    const url = `https://sheets.googleapis.com/v4/spreadsheets/${this.planilhaId}${caminho}`;
    for (let tentativa = 0; ; tentativa++) {
      const resp = await fetch(url, {
        ...init,
        headers: { Authorization: `Bearer ${await this.obterToken()}`, 'Content-Type': 'application/json', ...init.headers },
      });
      if (resp.ok) return resp.status === 204 ? null : resp.json();
      if ((resp.status === 429 || resp.status >= 500) && tentativa < 4) {
        await new Promise((r) => setTimeout(r, 500 * 2 ** tentativa + Math.random() * 300));
        continue;
      }
      const texto = (await resp.text()).slice(0, 500);
      console.error('Erro da planilha', resp.status, texto);
      if (resp.status === 403 && /SERVICE_DISABLED|has not been used|is disabled/i.test(texto)) {
        throw new ErroConexao('A Google Sheets API não está ativada no projeto do Google Cloud. Ative e tente de novo.');
      }
      if (resp.status === 403) throw new ErroConexao(`A conta de serviço não tem acesso. Compartilhe a planilha com ${this.email} como Editor.`);
      if (resp.status === 404) throw new ErroConexao('Planilha não encontrada. Confira o ID (o trecho entre /d/ e /edit no endereço).');
      throw new ErroConexao(`Erro da planilha (${resp.status}). Tente de novo em alguns segundos.`);
    }
  }

  private intervalo = (aba: string, resto = '') => encodeURIComponent(`'${aba}'${resto}`);

  async adicionarUnico(aba: NomeAba, linha: Record<string, string>, regras: RegraUnica[]): Promise<ResultadoUnico> {
    const r = conferirRegras(await this.lerFresco(aba), linha, regras);
    if (r.ok) await this.adicionar(aba, [linha]);
    return r;
  }

  /** Nome da planilha. Serve para testar a conexão. */
  async titulo(): Promise<string> {
    const r = await this.api('?fields=properties.title');
    return r.properties?.title ?? '';
  }

  /** Cria abas e colunas que estiverem faltando. Roda uma vez por instância. */
  private preparar(): Promise<void> {
    if (!this.preparado) {
      this.preparado = (async () => {
        const meta = await this.api('?fields=sheets.properties(sheetId,title)');
        const existentes = new Map<string, number>(
          meta.sheets.map((s: any) => [s.properties.title, s.properties.sheetId]),
        );
        const faltando = (Object.keys(ABAS) as NomeAba[]).filter((a) => !existentes.has(a));
        if (faltando.length) {
          const r = await this.api(':batchUpdate', {
            method: 'POST',
            body: JSON.stringify({
              requests: faltando.map((title) => ({
                addSheet: { properties: { title, gridProperties: { frozenRowCount: 1 } } },
              })),
            }),
          });
          r.replies.forEach((rep: any) => existentes.set(rep.addSheet.properties.title, rep.addSheet.properties.sheetId));
        }
        const abas = Object.keys(ABAS) as NomeAba[];
        const r = await this.api(
          `/values:batchGet?${abas.map((a) => `ranges=${this.intervalo(a, '!1:1')}`).join('&')}`,
        );
        for (let i = 0; i < abas.length; i++) {
          const aba = abas[i];
          const cab: string[] = (r.valueRanges[i].values?.[0] ?? []).map(String);
          const original = cab.length;
          for (const c of ABAS[aba]) if (!cab.includes(c)) cab.push(c);
          if (cab.length !== original) {
            await this.api(`/values/${this.intervalo(aba, '!A1')}?valueInputOption=RAW`, {
              method: 'PUT',
              body: JSON.stringify({ values: [cab] }),
            });
          }
          this.cabecalhos[aba] = cab;
        }
        // Lista suspensa de status na aba de inscrições, para facilitar a confirmação manual.
        const idInscricoes = existentes.get('Inscricoes');
        const colStatus = this.cabecalhos.Inscricoes.indexOf('status');
        if (idInscricoes !== undefined && colStatus >= 0) {
          await this.api(':batchUpdate', {
            method: 'POST',
            body: JSON.stringify({
              requests: [
                {
                  setDataValidation: {
                    range: { sheetId: idInscricoes, startRowIndex: 1, startColumnIndex: colStatus, endColumnIndex: colStatus + 1 },
                    rule: {
                      condition: {
                        type: 'ONE_OF_LIST',
                        values: ['Pendente', 'Confirmada', 'Recusada', 'Cancelada'].map((v) => ({ userEnteredValue: v })),
                      },
                      showCustomUi: true,
                      strict: false,
                    },
                  },
                },
              ],
            }),
          });
        }
      })().catch((e) => {
        this.preparado = null;
        throw e;
      });
    }
    return this.preparado;
  }

  lerFresco(aba: NomeAba) {
    return this.ler(aba);
  }
  async ler(aba: NomeAba) {
    return (await this.lerVarias([aba]))[aba];
  }
  async lerVarias(abas: NomeAba[]) {
    await this.preparar();
    const r = await this.api(
      `/values:batchGet?valueRenderOption=FORMATTED_VALUE&${abas.map((a) => `ranges=${this.intervalo(a, '!A1:ZZ')}`).join('&')}`,
    );
    const saida: Record<string, Linha[]> = {};
    abas.forEach((a, i) => {
      const valores: string[][] = r.valueRanges[i].values ?? [];
      if (valores[0]) this.cabecalhos[a] = valores[0].map(String);
      saida[a] = linhasDeValores(valores);
    });
    return saida;
  }
  async adicionar(aba: NomeAba, linhas: Record<string, string>[]) {
    const cab = await this.cabecalhoPara(aba, linhas);
    await this.api(`/values/${this.intervalo(aba, '!A1')}:append?valueInputOption=RAW&insertDataOption=INSERT_ROWS`, {
      method: 'POST',
      body: JSON.stringify({ values: linhas.map((l) => paraArray(aba, cab, l)) }),
    });
  }
  async atualizar(aba: NomeAba, numeroLinha: number, linha: Record<string, string>) {
    const cab = await this.cabecalhoPara(aba, [linha]);
    await this.api(`/values/${this.intervalo(aba, `!A${numeroLinha}`)}?valueInputOption=RAW`, {
      method: 'PUT',
      body: JSON.stringify({ values: [paraArray(aba, cab, linha)] }),
    });
  }
  /** Cabeçalho que contém todas as chaves a gravar; relê a planilha se aparecer coluna nova. */
  private async cabecalhoPara(aba: NomeAba, linhas: Record<string, string>[]): Promise<string[]> {
    await this.preparar();
    const chaves = new Set(linhas.flatMap((l) => Object.keys(l)).filter((k) => k !== '_linha'));
    const faltam = [...chaves].filter((k) => !this.cabecalhos[aba].includes(k));
    if (faltam.length) await this.garantirColunas(aba, faltam);
    return this.cabecalhos[aba];
  }
  async garantirColunas(aba: NomeAba, colunas: string[]) {
    await this.preparar();
    const r = await this.api(`/values/${this.intervalo(aba, '!1:1')}`);
    const cab: string[] = (r.values?.[0] ?? []).map(String);
    const faltam = colunas.filter((c) => !cab.includes(c));
    if (!faltam.length) { this.cabecalhos[aba] = cab; return; }
    const novo = [...cab, ...faltam];
    await this.api(`/values/${this.intervalo(aba, '!A1')}?valueInputOption=RAW`, { method: 'PUT', body: JSON.stringify({ values: [novo] }) });
    this.cabecalhos[aba] = novo;
  }
  async atualizarVarias(aba: NomeAba, itens: { numeroLinha: number; linha: Record<string, string> }[]) {
    if (!itens.length) return;
    const cab = await this.cabecalhoPara(aba, itens.map((i) => i.linha));
    await this.api('/values:batchUpdate', {
      method: 'POST',
      body: JSON.stringify({
        valueInputOption: 'RAW',
        data: itens.map(({ numeroLinha, linha }) => ({ range: `'${aba}'!A${numeroLinha}`, values: [paraArray(aba, cab, linha)] })),
      }),
    });
  }
  async substituirTudo(aba: NomeAba, linhas: Record<string, string>[]) {
    const cab = await this.cabecalhoPara(aba, linhas);
    await this.api(`/values/${this.intervalo(aba, '!A2:ZZ')}:clear`, { method: 'POST', body: '{}' });
    if (linhas.length) {
      await this.api(`/values/${this.intervalo(aba, '!A2')}?valueInputOption=RAW`, {
        method: 'PUT',
        body: JSON.stringify({ values: linhas.map((l) => paraArray(aba, cab, l)) }),
      });
    }
  }
}

// ---------------------------------------------------------------------------
// Apps Script publicado como "App da Web" na própria planilha (forma mais simples de conectar)
// ---------------------------------------------------------------------------

/** Versão mínima do script colado na planilha que este app entende. */
export const VERSAO_SCRIPT = 1;
/** Versão mais nova do script (scripts/conexao-apps-script.gs). */
export const VERSAO_SCRIPT_ATUAL = 3;

class ArmazenamentoAppsScript implements Armazenamento {
  /** Versão do script colado na planilha (descoberta nas respostas). */
  versao = 0;
  constructor(private url: string, private token: string) {}

  /**
   * Chama o script. Com muita gente ao mesmo tempo, o Google pode pedir para esperar:
   * tenta de novo, espaçando, por até ~7 s (a função do Netlify tem ~10 s). Passou disso,
   * lança ErroOcupado e o site do voluntário tenta de novo sozinho.
   */
  private async chamar(acao: string, dados: Record<string, unknown> = {}): Promise<any> {
    const inicio = Date.now();
    const PRAZO = 6000;
    const esperar = async (tentativa: number) => {
      // No máximo 2 novas tentativas aqui: se o Google está lotado, insistir rápido só piora.
      // Depois disso o site do voluntário tenta de novo, com esperas maiores.
      if (tentativa >= 2) return false;
      const espera = 700 * (tentativa + 1) + Math.random() * 800;
      if (Date.now() - inicio + espera > PRAZO) return false;
      await new Promise((r) => setTimeout(r, espera));
      return true;
    };
    for (let tentativa = 0; ; tentativa++) {
      let resp: Response;
      let texto: string;
      try {
        resp = await fetch(this.url, {
          method: 'POST',
          redirect: 'follow',
          headers: { 'Content-Type': 'text/plain;charset=utf-8' },
          // Segunda barreira contra fórmulas: o script grava com setValues, que transforma "=..." em fórmula.
          // O apóstrofo no começo faz a planilha guardar como texto (e ele não aparece na célula).
          body: JSON.stringify({ token: this.token, acao, ...dados }, (k, v) =>
            typeof v === 'string' && k !== 'token' && /^[=+\-@]/.test(v) ? `'${v}` : v,
          ),
          signal: AbortSignal.timeout(Math.max(1500, PRAZO + 2000 - (Date.now() - inicio))),
        });
        texto = await resp.text();
      } catch {
        if (await esperar(tentativa)) continue;
        throw new ErroOcupado('O script da planilha demorou para responder.');
      }
      if (resp.status === 404) throw new ErroConexao('URL do App da Web não encontrada. Copie de novo a URL que termina em /exec.');
      // Página de login do Google (implantação sem "Qualquer pessoa"). Páginas de "muitos acessos" não têm isto.
      const pareceLogin =
        /accounts\.google\.com/i.test(resp.url) || /ServiceLogin|accounts\.google\.com\/v3\/signin|signin\/identifier|AccountChooser/i.test(texto);
      if (resp.status === 429 || resp.status >= 500 || (/<html|<!doctype/i.test(texto) && !pareceLogin)) {
        // Limite de execuções simultâneas do Google ou instabilidade: espera e tenta de novo.
        if (await esperar(tentativa)) continue;
        throw new ErroOcupado(`O Google pediu para esperar (${resp.status}).`);
      }
      let j: any;
      try {
        j = JSON.parse(texto);
      } catch {
        console.error('Resposta inesperada do Apps Script', resp.status, texto.slice(0, 300));
        throw new ErroConexao(
          pareceLogin
            ? 'O Google pediu login para abrir o script. Na implantação, use "Quem pode acessar: Qualquer pessoa" e implante de novo.'
            : `O script respondeu de um jeito inesperado (${resp.status}).`,
        );
      }
      if (!j.ok) {
        if (j.erro === 'token') throw new ErroConexao('O token não confere com o do script. Copie o código do script de novo, cole na planilha, salve e faça uma nova implantação.');
        // Só "ocupado" de verdade: outros erros do script não devem virar "tente de novo" para sempre.
        if (j.erro === 'ocupado' || /^Lock timeout|too many simultaneous/i.test(String(j.erro))) {
          if (await esperar(tentativa)) continue;
          throw new ErroOcupado('Fila da planilha cheia.');
        }
        if (/Ação desconhecida/.test(String(j.erro))) throw new ErroScriptAntigo(String(j.erro));
        throw new ErroConexao(`Erro no script da planilha: ${String(j.erro).slice(0, 200)}`);
      }
      this.versao = Number(j.versao) || 0;
      if (this.versao < VERSAO_SCRIPT) {
        throw new ErroConexao('O código do script na planilha está desatualizado. Copie o código de novo pelo painel e faça uma nova implantação.');
      }
      return j.dados;
    }
  }

  async adicionarUnico(aba: NomeAba, linha: Record<string, string>, regras: RegraUnica[]): Promise<ResultadoUnico> {
    if (this.versao !== 1) {
      try {
        // Script v2: confere e grava de uma vez, dentro da trava da planilha.
        return await this.chamar('adicionarUnico', { aba, linha: semLinha(linha), regras });
      } catch (e) {
        if (!(e instanceof ErroScriptAntigo)) throw e;
        this.versao = 1;
      }
    }
    // Script v1 (antigo): confere e grava em dois passos.
    const r = conferirRegras(await this.lerFresco(aba), linha, regras);
    if (r.ok) await this.adicionar(aba, [linha]);
    return r;
  }

  /** Nome e ID da planilha (e cria as abas que faltarem). */
  info(): Promise<{ titulo: string; id: string; url: string }> {
    return this.chamar('info');
  }

  lerFresco(aba: NomeAba) {
    return this.ler(aba);
  }
  async ler(aba: NomeAba) {
    return (await this.lerVarias([aba]))[aba];
  }
  async lerVarias(abas: NomeAba[]) {
    const r = await this.chamar('ler', { abas });
    const saida: Record<string, Linha[]> = {};
    for (const a of abas) saida[a] = linhasDeValores((r?.[a] ?? []).map((l: unknown[]) => l.map((v) => String(v ?? ''))));
    return saida;
  }
  async adicionar(aba: NomeAba, linhas: Record<string, string>[]) {
    if (linhas.length) await this.chamar('adicionar', { aba, linhas });
  }
  async atualizar(aba: NomeAba, numeroLinha: number, linha: Record<string, string>) {
    await this.atualizarVarias(aba, [{ numeroLinha, linha }]);
  }
  async atualizarVarias(aba: NomeAba, itens: { numeroLinha: number; linha: Record<string, string> }[]) {
    if (!itens.length) return;
    await this.chamar('atualizar', { aba, itens: itens.map((i) => ({ linha: i.numeroLinha, dados: semLinha(i.linha) })) });
  }
  async substituirTudo(aba: NomeAba, linhas: Record<string, string>[]) {
    await this.chamar('substituir', { aba, linhas: linhas.map(semLinha) });
  }
  async garantirColunas(aba: NomeAba, colunas: string[]) {
    await this.chamar('colunas', { aba, colunas });
  }
}

const semLinha = (l: Record<string, string>) => {
  const { _linha, ...resto } = l as Record<string, string> & { _linha?: string };
  return resto;
};

/** Testa a conexão com o App da Web antes de salvar. */
export async function testarAppsScript(url: string, token: string) {
  return new ArmazenamentoAppsScript(url, token).info();
}

// ---------------------------------------------------------------------------
// Cache curto em memória para poupar a cota do Google (60 leituras/min).
// ---------------------------------------------------------------------------

class ComCache implements Armazenamento {
  private cache = new Map<string, { ate: number; dados: Linha[] }>();
  constructor(
    readonly base: Armazenamento,
    private validadeMs: Partial<Record<NomeAba, number>>,
  ) {}

  private invalidar(aba: NomeAba) {
    this.cache.delete(aba);
  }
  async lerFresco(aba: NomeAba) {
    this.invalidar(aba);
    return this.ler(aba);
  }
  async ler(aba: NomeAba) {
    return (await this.lerVarias([aba]))[aba];
  }
  async lerVarias(abas: NomeAba[]) {
    const agora = Date.now();
    const faltando = abas.filter((a) => !((this.cache.get(a)?.ate ?? 0) > agora));
    if (faltando.length) {
      const novos = await this.base.lerVarias(faltando);
      for (const a of faltando) this.cache.set(a, { ate: agora + (this.validadeMs[a] ?? 0), dados: novos[a] });
    }
    const r: Record<string, Linha[]> = {};
    for (const a of abas) r[a] = this.cache.get(a)!.dados.map((l) => ({ ...l }));
    return r;
  }
  async adicionar(aba: NomeAba, linhas: Record<string, string>[]) {
    this.invalidar(aba);
    await this.base.adicionar(aba, linhas);
  }
  async atualizar(aba: NomeAba, n: number, linha: Record<string, string>) {
    this.invalidar(aba);
    await this.base.atualizar(aba, n, linha);
  }
  async atualizarVarias(aba: NomeAba, itens: { numeroLinha: number; linha: Record<string, string> }[]) {
    this.invalidar(aba);
    await this.base.atualizarVarias(aba, itens);
  }
  async substituirTudo(aba: NomeAba, linhas: Record<string, string>[]) {
    this.invalidar(aba);
    await this.base.substituirTudo(aba, linhas);
  }
  async garantirColunas(aba: NomeAba, colunas: string[]) {
    this.invalidar(aba);
    await this.base.garantirColunas(aba, colunas);
  }
  async adicionarUnico(aba: NomeAba, linha: Record<string, string>, regras: RegraUnica[]) {
    this.invalidar(aba);
    return this.base.adicionarUnico(aba, linha, regras);
  }
}

// ---------------------------------------------------------------------------
// Qual planilha usar: a configurada no painel, depois a das variáveis do Netlify,
// depois o arquivo local (só para testes). Sem nenhuma, o app fica em "modo de configuração".
// ---------------------------------------------------------------------------

export interface EstadoConexao {
  modo: 'google' | 'local' | 'configuracao';
  /** Como a planilha está ligada: script colado na planilha ou conta de serviço do Google Cloud. */
  metodo?: 'appsscript' | 'conta_servico';
  url?: string;
  origem: 'painel' | 'netlify' | 'local' | null;
  planilha_id: string;
  email: string;
}

const VALIDADES: Partial<Record<NomeAba, number>> = {
  Config: 30_000, Campos: 30_000, Listas: 30_000, Pontos: 30_000, Eventos: 15_000, Perfis: 30_000, Usuarios: 10_000, Inscricoes: 5_000,
};

let atual: { assinatura: string; estado: EstadoConexao; inst: Armazenamento | null } | null = null;

/** Escolhe a conexão a cada requisição (a configuração do painel fica em cache por 30 s). */
export async function prepararArmazenamento(): Promise<EstadoConexao> {
  const { lerConexao } = await import('./conexao');
  const painel = await lerConexao();
  const { DATA_BACKEND, GOOGLE_SHEET_ID, GOOGLE_SERVICE_ACCOUNT_EMAIL, GOOGLE_PRIVATE_KEY } = process.env;

  let estado: EstadoConexao;
  let criar: (() => Armazenamento) | null = null;
  if (painel?.metodo === 'appsscript') {
    estado = { modo: 'google', origem: 'painel', metodo: 'appsscript', url: painel.url, planilha_id: painel.planilha_id, email: '' };
    criar = () => new ArmazenamentoAppsScript(painel.url, painel.chave);
  } else if (painel) {
    estado = { modo: 'google', origem: 'painel', metodo: 'conta_servico', planilha_id: painel.planilha_id, email: painel.email };
    criar = () => new ArmazenamentoGoogle(painel.planilha_id, painel.email, painel.chave);
  } else if (GOOGLE_SHEET_ID && GOOGLE_SERVICE_ACCOUNT_EMAIL && GOOGLE_PRIVATE_KEY) {
    estado = { modo: 'google', origem: 'netlify', metodo: 'conta_servico', planilha_id: GOOGLE_SHEET_ID, email: GOOGLE_SERVICE_ACCOUNT_EMAIL };
    criar = () => new ArmazenamentoGoogle(GOOGLE_SHEET_ID, GOOGLE_SERVICE_ACCOUNT_EMAIL, GOOGLE_PRIVATE_KEY.replace(/\\n/g, '\n'));
  } else if (DATA_BACKEND === 'local') {
    estado = { modo: 'local', origem: 'local', planilha_id: '', email: '' };
    criar = () => new ArmazenamentoLocal();
  } else {
    estado = { modo: 'configuracao', origem: null, planilha_id: '', email: '' };
  }

  const assinatura = `${estado.modo}|${estado.metodo ?? ''}|${estado.url ?? ''}|${estado.planilha_id}|${estado.email}|${painel?.atualizado_em ?? ''}`;
  if (!atual || atual.assinatura !== assinatura) {
    atual = { assinatura, estado, inst: criar ? new ComCache(criar(), VALIDADES) : null };
  }
  return estado;
}

/** Versão do script da planilha em uso (0 = ainda não sabemos ou não é Apps Script). */
export function versaoDoScript(): number {
  const base = (atual?.inst as ComCache | null)?.base;
  return base instanceof ArmazenamentoAppsScript ? base.versao : 0;
}

/** O armazenamento escolhido em prepararArmazenamento(). */
export function armazenamento(): Armazenamento {
  if (!atual?.inst) throw new ErroConexao('O app ainda não está conectado a uma planilha.');
  return atual.inst;
}

/** Erro de conexão com mensagem que dá para mostrar ao administrador. */
export class ErroConexao extends Error {}

/** Muita gente ao mesmo tempo: não é defeito, é só esperar e tentar de novo. */
export class ErroOcupado extends ErroConexao {}

class ErroScriptAntigo extends Error {}

/** Testa uma conexão antes de salvar. Devolve o nome da planilha ou lança ErroConexao com a explicação. */
export async function testarPlanilhaGoogle(planilhaId: string, email: string, chave: string): Promise<string> {
  const g = new ArmazenamentoGoogle(planilhaId, email, chave);
  return g.titulo();
}

