/**
 * Mutirão Maanaim — conexão da planilha com o app de inscrição.
 *
 * Este código é gerado pelo painel do app (aba Conexão) já com o seu token.
 * Ele recebe os pedidos do app (ler e gravar inscrições, eventos, usuários…) e
 * cria as abas e colunas que faltarem. Só aceita pedidos com o token abaixo.
 *
 * Instalação (uma única vez):
 * 1. Na planilha: Extensões → Apps Script. Apague o que estiver lá e cole este código.
 * 2. Salve (ícone de disquete).
 * 3. Implantar → Nova implantação → engrenagem → App da Web.
 *    Executar como: Eu.  Quem pode acessar: Qualquer pessoa.  Implantar e autorizar.
 * 4. Copie a URL do app da Web (termina em /exec) e cole no painel do app.
 *
 * Não compartilhe este código: o token dá acesso aos dados da planilha.
 *
 * @OnlyCurrentDoc  (o script só consegue mexer nesta planilha, nada mais do seu Google Drive)
 */

var TOKEN = '__TOKEN__';
var VERSAO = 3;

/** Coluna que identifica cada linha: as alterações procuram a linha por ela (ordenar a planilha não atrapalha). */
var CHAVES = { Inscricoes: 'id', Eventos: 'id', Campos: 'id', Usuarios: 'cpf', Perfis: 'nome', Config: 'chave' };

/** Quanto tempo esperar a vez para gravar. Se passar disso, o app tenta de novo sozinho. */
var ESPERA_TRAVA_MS = 7000;

var ABAS = {
  Inscricoes: [
    'id', 'evento_id', 'criado_em', 'atualizado_em', 'status',
    'nome', 'sexo', 'whatsapp', 'cpf', 'nascimento',
    'voluntario', 'equipe',
    'igreja', 'municipio_igreja', 'pastor', 'celular_pastor', 'funcao_igreja',
    'tipo_ida', 'horario_van_ida', 'municipio_embarque', 'ponto_embarque',
    'chegada', 'dia_chegada',
    'volta_van', 'municipio_desembarque',
    'habilidades', 'outra_habilidade', 'aceite_lgpd',
    'van_ida', 'van_volta', 'observacao_admin'
  ],
  Eventos: [
    'id', 'nome', 'data', 'local', 'regiao', 'situacao', 'horarios_van', 'lugares_van',
    'aviso_inscricao', 'aviso_volta', 'link_grupo', 'criado_em'
  ],
  Usuarios: [
    'login', 'cpf', 'nome', 'perfil', 'senha_hash', 'trocar_senha', 'tentativas', 'bloqueado_ate',
    'versao_sessao', 'ativo', 'criado_em'
  ],
  Perfis: ['nome', 'permissoes'],
  Listas: ['tipo', 'valor', 'ordem'],
  Pontos: ['municipio', 'nome', 'ativo'],
  Config: ['chave', 'valor'],
  Campos: ['id', 'chave', 'evento_id', 'local', 'rotulo', 'ajuda', 'tipo', 'opcoes', 'obrigatorio', 'ativo', 'ordem']
};

var ABAS_DO_SISTEMA = ['Usuarios', 'Perfis', 'Config', 'Campos', 'Eventos'];
var STATUS = ['Pendente', 'Confirmada', 'Recusada', 'Cancelada'];
var COR_TITULO = '#003366';

// ---------------------------------------------------------------------------
// Pedidos do app
// ---------------------------------------------------------------------------

function doGet() {
  return responder({ ok: true, app: 'mutirao-maanaim', versao: VERSAO, mensagem: 'Conexão ativa. Volte ao painel do app e clique em Testar conexão.' });
}

function doPost(e) {
  try {
    var pedido = JSON.parse(e.postData.contents);
    if (!tokenConfere(pedido.token)) return responder({ ok: false, erro: 'token' });
    return responder({ ok: true, versao: VERSAO, dados: executar(pedido) });
  } catch (err) {
    var texto = String((err && err.message) || err);
    // Muita gente gravando ao mesmo tempo: o app tenta de novo.
    if (/^ocupado|Lock timeout|too many simultaneous|Service invoked too many/i.test(texto)) return responder({ ok: false, erro: 'ocupado' });
    return responder({ ok: false, erro: texto });
  }
}

function executar(p) {
  switch (p.acao) {
    case 'info':
      Object.keys(ABAS).forEach(function (nome) { obterAba(nome); });
      var pl = SpreadsheetApp.getActiveSpreadsheet();
      return { titulo: pl.getName(), id: pl.getId(), url: pl.getUrl() };
    case 'ler':
      var saida = {};
      (p.abas || []).forEach(function (nome) {
        var aba = obterAba(nome);
        saida[nome] = aba.getLastRow() ? aba.getRange(1, 1, aba.getLastRow(), Math.max(aba.getLastColumn(), 1)).getDisplayValues() : [];
      });
      return saida;
    case 'adicionar':
      return comTrava(function () { return adicionar(p.aba, p.linhas || []); });
    case 'adicionarUnico':
      return comTrava(function () { return adicionarUnico(p.aba, p.linha || {}, p.regras || []); });
    case 'atualizar':
      return comTrava(function () { return atualizar(p.aba, p.itens || []); });
    case 'substituir':
      return comTrava(function () { return substituir(p.aba, p.linhas || []); });
    case 'colunas':
      return comTrava(function () { return cabecalhoCom(obterAba(p.aba), p.colunas || []).length; });
    default:
      throw new Error('Ação desconhecida: ' + p.acao);
  }
}

function adicionar(nome, linhas) {
  if (!linhas.length) return 0;
  var aba = obterAba(nome);
  var cab = cabecalhoCom(aba, chavesDe(linhas));
  var valores = linhas.map(function (l) { return paraLinha(cab, l); });
  var inicio = aba.getLastRow() + 1;
  garantirLinhas(aba, inicio + valores.length - 1);
  var faixa = aba.getRange(inicio, 1, valores.length, cab.length);
  faixa.setNumberFormat('@');
  faixa.setValues(valores);
  return valores.length;
}

/**
 * Grava uma linha só se não houver outra igual pelas regras (tudo dentro da trava, de uma vez).
 * regras: [{ colunas: ['evento_id', 'cpf'], exceto: { coluna: 'status', valor: 'Cancelada' } }]
 * Devolve { ok: true } ou { ok: false, regra: índice, existente: {..} }.
 */
function adicionarUnico(nome, linha, regras) {
  var aba = obterAba(nome);
  var cab = cabecalhoCom(aba, Object.keys(linha));
  var ultima = aba.getLastRow();
  if (ultima >= 2) {
    // Lê só as colunas usadas nas regras (rápido mesmo com muitas inscrições).
    var precisa = {};
    regras.forEach(function (r) {
      r.colunas.forEach(function (c) { precisa[c] = true; });
      if (r.exceto) precisa[r.exceto.coluna] = true;
    });
    var colunas = {};
    Object.keys(precisa).forEach(function (c) {
      var idx = cab.indexOf(c);
      colunas[c] = idx < 0 ? null : aba.getRange(2, idx + 1, ultima - 1, 1).getDisplayValues();
    });
    for (var r = 0; r < regras.length; r++) {
      var regra = regras[r];
      if (regra.colunas.some(function (c) { return !colunas[c]; })) continue;
      for (var n = 0; n < ultima - 1; n++) {
        var igual = regra.colunas.every(function (c) { return String(colunas[c][n][0]) === String(linha[c] || ''); });
        var excluida = regra.exceto && colunas[regra.exceto.coluna] && String(colunas[regra.exceto.coluna][n][0]) === String(regra.exceto.valor);
        if (igual && !excluida) {
          var v = aba.getRange(n + 2, 1, 1, cab.length).getDisplayValues()[0];
          var existente = {};
          cab.forEach(function (c, k) { existente[c] = v[k]; });
          return { ok: false, regra: r, existente: existente };
        }
      }
    }
  }
  adicionar(nome, [linha]);
  return { ok: true };
}

/** Número da linha (1 = cabeçalho) cuja coluna-chave tem o valor, ou 0. */
function linhaPelaChave(aba, cab, coluna, valor) {
  var col = cab.indexOf(coluna);
  var ultima = aba.getLastRow();
  if (col < 0 || ultima < 2 || !valor) return 0;
  var valores = aba.getRange(2, col + 1, ultima - 1, 1).getDisplayValues();
  for (var i = 0; i < valores.length; i++) if (String(valores[i][0]) === String(valor)) return i + 2;
  return 0;
}

function atualizar(nome, itens) {
  if (!itens.length) return 0;
  var aba = obterAba(nome);
  var cab = cabecalhoCom(aba, chavesDe(itens.map(function (i) { return i.dados; })));
  var chave = CHAVES[nome];
  itens.forEach(function (i) {
    var n = Number(i.linha);
    // Procura a linha pelo código (id, CPF…): se a planilha foi ordenada, ainda acha a certa.
    if (chave && i.dados && i.dados[chave]) {
      var achada = linhaPelaChave(aba, cab, chave, i.dados[chave]);
      if (!achada) throw new Error('Registro não encontrado: ' + i.dados[chave]);
      n = achada;
    }
    if (!(n >= 2)) throw new Error('Linha inválida: ' + i.linha);
    garantirLinhas(aba, n);
    var faixa = aba.getRange(n, 1, 1, cab.length);
    faixa.setNumberFormat('@');
    faixa.setValues([paraLinha(cab, i.dados)]);
  });
  return itens.length;
}

function substituir(nome, linhas) {
  var aba = obterAba(nome);
  var cab = cabecalhoCom(aba, chavesDe(linhas));
  var ultima = aba.getLastRow();
  if (ultima >= 2) aba.getRange(2, 1, ultima - 1, Math.max(aba.getLastColumn(), cab.length)).clearContent();
  if (linhas.length) {
    garantirLinhas(aba, linhas.length + 1);
    var faixa = aba.getRange(2, 1, linhas.length, cab.length);
    faixa.setNumberFormat('@');
    faixa.setValues(linhas.map(function (l) { return paraLinha(cab, l); }));
  }
  return linhas.length;
}

// ---------------------------------------------------------------------------
// Abas e colunas
// ---------------------------------------------------------------------------

/** Só as abas do app podem ser usadas. Cria a aba com o cabeçalho se ela não existir. */
function obterAba(nome) {
  if (!ABAS.hasOwnProperty(nome)) throw new Error('Aba não permitida: ' + nome);
  var planilha = SpreadsheetApp.getActiveSpreadsheet();
  var aba = planilha.getSheetByName(nome);
  if (!aba) {
    aba = planilha.insertSheet(nome);
    formatarAba(aba, nome, cabecalhoCom(aba, ABAS[nome]));
    apagarAbaPadraoVazia(planilha);
  } else if (!aba.getLastRow()) {
    cabecalhoCom(aba, ABAS[nome]);
  }
  return aba;
}

/** Garante que o cabeçalho tem as colunas pedidas (acrescenta no fim). Devolve o cabeçalho. */
function cabecalhoCom(aba, colunas) {
  var ultima = Math.max(aba.getLastColumn(), 1);
  var atual = aba.getRange(1, 1, 1, ultima).getDisplayValues()[0];
  while (atual.length && String(atual[atual.length - 1]).trim() === '') atual.pop();
  var faltando = colunas.filter(function (c) { return c && c !== '_linha' && atual.indexOf(c) === -1; });
  // as colunas padrão da aba vêm primeiro, na ordem certa
  var padrao = (ABAS[aba.getName()] || []).filter(function (c) { return atual.indexOf(c) === -1 && faltando.indexOf(c) !== -1; });
  var extras = faltando.filter(function (c) { return padrao.indexOf(c) === -1; });
  var novo = atual.concat(padrao, extras);
  if (novo.length !== atual.length) {
    if (aba.getMaxColumns() < novo.length) aba.insertColumnsAfter(aba.getMaxColumns(), novo.length - aba.getMaxColumns());
    var faixa = aba.getRange(1, 1, 1, novo.length);
    faixa.setNumberFormat('@');
    faixa.setValues([novo]);
    faixa.setFontWeight('bold').setFontColor('#FFFFFF').setBackground(COR_TITULO);
    aba.setFrozenRows(1);
  }
  return novo;
}

function chavesDe(linhas) {
  var chaves = [];
  linhas.forEach(function (l) {
    Object.keys(l || {}).forEach(function (k) { if (chaves.indexOf(k) === -1) chaves.push(k); });
  });
  return chaves;
}

function paraLinha(cab, obj) {
  return cab.map(function (c) {
    var v = obj && obj[c];
    var t = v === undefined || v === null ? '' : String(v);
    // Nunca grava fórmula vinda do app: o apóstrofo faz a planilha guardar como texto.
    return /^[=+\-@]/.test(t) ? "'" + t : t;
  });
}

function garantirLinhas(aba, ate) {
  if (aba.getMaxRows() < ate) aba.insertRowsAfter(aba.getMaxRows(), ate - aba.getMaxRows() + 100);
}

function comTrava(fn) {
  var trava = LockService.getScriptLock();
  if (!trava.tryLock(ESPERA_TRAVA_MS)) throw new Error('ocupado: trava');
  try {
    return fn();
  } finally {
    trava.releaseLock();
  }
}

function tokenConfere(recebido) {
  if (typeof recebido !== 'string' || TOKEN.indexOf('__') === 0 || recebido.length !== TOKEN.length) return false;
  var dif = 0;
  for (var i = 0; i < TOKEN.length; i++) dif |= TOKEN.charCodeAt(i) ^ recebido.charCodeAt(i);
  return dif === 0;
}

function responder(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}

// ---------------------------------------------------------------------------
// Visual da planilha (também pelo menu "Mutirão")
// ---------------------------------------------------------------------------

function onOpen() {
  SpreadsheetApp.getUi()
    .createMenu('Mutirão')
    .addItem('Criar ou atualizar abas', 'criarAbas')
    .addToUi();
}

function criarAbas() {
  var planilha = SpreadsheetApp.getActiveSpreadsheet();
  Object.keys(ABAS).forEach(function (nome) {
    var aba = obterAba(nome);
    formatarAba(aba, nome, cabecalhoCom(aba, ABAS[nome]));
  });
  apagarAbaPadraoVazia(planilha);
  planilha.setActiveSheet(planilha.getSheetByName('Inscricoes'));
  planilha.toast('Abas prontas.', 'Mutirão', 5);
}

function formatarAba(aba, nome, cabecalho) {
  aba.setFrozenRows(1);
  aba.getRange(1, 1, 1, cabecalho.length).setFontWeight('bold').setFontColor('#FFFFFF').setBackground(COR_TITULO);
  aba.getRange(1, 1, aba.getMaxRows(), cabecalho.length).setNumberFormat('@');
  if (nome === 'Inscricoes') prepararStatus(aba, cabecalho);
  if (nome === 'Usuarios') {
    var colSenha = cabecalho.indexOf('senha_hash') + 1;
    if (colSenha > 0) aba.hideColumns(colSenha);
  }
  if (ABAS_DO_SISTEMA.indexOf(nome) !== -1 && !aba.getProtections(SpreadsheetApp.ProtectionType.SHEET).length) {
    aba.protect().setDescription('Aba do sistema: altere pelo painel do app').setWarningOnly(true);
  }
}

function prepararStatus(aba, cabecalho) {
  var col = cabecalho.indexOf('status') + 1;
  if (col < 1) return;
  var faixa = aba.getRange(2, col, aba.getMaxRows() - 1, 1);
  faixa.setDataValidation(SpreadsheetApp.newDataValidation().requireValueInList(STATUS, true).setAllowInvalid(true).build());
  var cores = {
    Pendente: ['#FEF3C7', '#78350F'],
    Confirmada: ['#D1FAE5', '#064E3B'],
    Recusada: ['#FEE2E2', '#7F1D1D'],
    Cancelada: ['#E5E7EB', '#374151']
  };
  var regras = aba.getConditionalFormatRules().filter(function (r) {
    return !r.getRanges().some(function (g) { return g.getColumn() === col; });
  });
  STATUS.forEach(function (s) {
    regras.push(SpreadsheetApp.newConditionalFormatRule().whenTextEqualTo(s)
      .setBackground(cores[s][0]).setFontColor(cores[s][1]).setRanges([faixa]).build());
  });
  aba.setConditionalFormatRules(regras);
}

function apagarAbaPadraoVazia(planilha) {
  ['Página1', 'Pagina1', 'Sheet1', 'Planilha1'].forEach(function (nome) {
    var aba = planilha.getSheetByName(nome);
    if (aba && aba.getLastRow() === 0 && planilha.getSheets().length > 1) planilha.deleteSheet(aba);
  });
}
