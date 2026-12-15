// Relatórios: listas prontas dos inscritos, para ver na tela, baixar em Excel ou em PDF.
// - Inscrição: nome, sexo, CPF e nascimento (CPF e nascimento só completos para quem tem permissão).
// - Listagem geral: nome e equipe.
// - Transporte: quem vai de van, por município, ponto de embarque e nome.

import { useMemo, useState } from 'react';
import { Download, FileText, RefreshCw } from 'lucide-react';
import { TIPOS_IDA, type Inscricao } from '../../shared/tipos';
import { dataISOparaBR, idadeEm, lerDataBR, lerDataISO } from '../../shared/validacao';
import { Aviso, Botao, Carregando, cx } from '../components/ui';
import type { ContextoPainel } from './Painel';
import { ativas, baixarExcel, horaCurta, usarInscricoes } from './comum';
import type { BlocoRelatorio, NumeroRelatorio } from './relatorioPdf';

type IdRelatorio = 'inscricao' | 'geral' | 'transporte' | 'conferencia';

const RELATORIOS: { id: IdRelatorio; titulo: string; descricao: string }[] = [
  { id: 'inscricao', titulo: 'Inscrição', descricao: 'Nome, sexo, CPF e data de nascimento' },
  { id: 'geral', titulo: 'Listagem geral de inscritos', descricao: 'Nome completo e equipe' },
  { id: 'transporte', titulo: 'Transporte', descricao: 'Quem vai de van, por município e local de embarque' },
  { id: 'conferencia', titulo: 'Conferência', descricao: 'Dados pessoais, idade, pastor, função na igreja e equipe' },
];

/** Nome do horário da van: Manhã (antes das 12h), Tarde (até 17h) ou Noite. */
export function periodoVan(hora: string) {
  const h = Number(hora.slice(0, 2));
  if (!hora || Number.isNaN(h)) return 'Horário não informado';
  return `${h < 12 ? 'Manhã' : h < 17 ? 'Tarde' : 'Noite'} (${hora})`;
}

const porNome = (a: Inscricao, b: Inscricao) => a.nome.localeCompare(b.nome, 'pt-BR');
const pt = (a: string, b: string) => a.localeCompare(b, 'pt-BR');
const textoSexo = (s: string) => (s === 'F' || s === 'M' ? s : '-');
const pessoas = (n: number) => `${n} ${n === 1 ? 'pessoa' : 'pessoas'}`;

/** Um relatório pronto: colunas, linhas da tela e os pedaços do PDF. */
interface Montado {
  colunas: string[];
  /** Linhas da tela; `grupo` é uma linha de título (ex.: município e ponto); `destaque` pinta de amarelo. */
  linhas: { celulas: string[]; grupo?: boolean; destaque?: boolean }[];
  /** Linhas para o Excel (sem as linhas de título). */
  excel: string[][];
  numeros: NumeroRelatorio[];
  blocos: BlocoRelatorio[];
}

/** `horario`: só no Transporte; vazio = todos os horários da van. */
function montar(id: IdRelatorio, lista: Inscricao[], horario = '', dataEvento = ''): Montado {
  const ordenada = [...lista].sort(porNome);

  if (id === 'conferencia') {
    // Idade na data do evento (a mesma regra que bloqueia menores de 18 na inscrição).
    const referencia = lerDataISO(dataEvento) ?? new Date();
    const anos = (i: Inscricao) => {
      const nasc = lerDataBR(i.nascimento);
      return nasc ? idadeEm(nasc, referencia) : null;
    };
    const idade = (i: Inscricao) => String(anos(i) ?? '-');
    // Destaque em amarelo: 18 anos ou menos na data do evento.
    const jovem = (i: Inscricao) => (anos(i) ?? 99) <= 18;
    const colunas = ['Nome completo', 'CPF', 'Data de nascimento', 'Idade', 'Nome do pastor', 'Telefone do pastor', 'Função na igreja', 'Equipe'];
    const linhas = ordenada.map((i) => [
      i.nome, i.cpf || '-', i.nascimento || '-', idade(i), i.pastor || '-', i.celular_pastor || '-', i.funcao_igreja || '-',
      i.equipe || 'Sem equipe (será encaminhado)',
    ]);
    const idades = ordenada.map((i) => lerDataBR(i.nascimento)).filter((d): d is Date => !!d).map((d) => idadeEm(d, referencia));
    const comDestaque = linhas.map((celulas, n) => ({ celulas, destaque: jovem(ordenada[n]) }));
    return {
      colunas,
      linhas: comDestaque,
      excel: linhas,
      numeros: [
        { rotulo: 'Inscritos', valor: lista.length, tom: 'texto' },
        { rotulo: 'Idade média', valor: idades.length ? Math.round(idades.reduce((s, n) => s + n, 0) / idades.length) : 0, tom: 'neutro' },
        { rotulo: '18 anos ou menos', valor: idades.filter((n) => n <= 18).length, tom: 'aviso' },
        { rotulo: 'Sem equipe', valor: lista.filter((i) => !i.equipe).length, tom: 'aviso' },
      ],
      blocos: [{ secao: 'Conferência', titulo: `Inscritos (${pessoas(lista.length)}) · em amarelo: 18 anos ou menos`, colunas, linhas: comDestaque }],
    };
  }

  if (id === 'inscricao') {
    const linhas = ordenada.map((i) => [i.nome, textoSexo(i.sexo), i.cpf || '-', i.nascimento || '-']);
    const colunas = ['Nome completo', 'Sexo', 'CPF', 'Data de nascimento'];
    return {
      colunas,
      linhas: linhas.map((celulas) => ({ celulas })),
      excel: linhas,
      numeros: [
        { rotulo: 'Inscritos', valor: lista.length, tom: 'texto' },
        { rotulo: 'Feminino', valor: lista.filter((i) => i.sexo === 'F').length, tom: 'neutro' },
        { rotulo: 'Masculino', valor: lista.filter((i) => i.sexo === 'M').length, tom: 'neutro' },
      ],
      blocos: [{ secao: 'Inscrição', titulo: `Inscritos (${pessoas(lista.length)})`, colunas, linhas: linhas.map((celulas) => ({ celulas })) }],
    };
  }

  if (id === 'geral') {
    const linhas = ordenada.map((i) => [i.nome, i.equipe || 'Sem equipe (será encaminhado)']);
    const colunas = ['Nome completo', 'Equipe'];
    return {
      colunas,
      linhas: linhas.map((celulas) => ({ celulas })),
      excel: linhas,
      numeros: [
        { rotulo: 'Inscritos', valor: lista.length, tom: 'texto' },
        { rotulo: 'Equipes com inscritos', valor: new Set(lista.map((i) => i.equipe).filter(Boolean)).size, tom: 'neutro' },
        { rotulo: 'Sem equipe', valor: lista.filter((i) => !i.equipe).length, tom: 'aviso' },
      ],
      blocos: [{ secao: 'Listagem geral', titulo: `Inscritos (${pessoas(lista.length)})`, colunas, linhas: linhas.map((celulas) => ({ celulas })) }],
    };
  }

  // Transporte: só quem vai de van, por município, ponto de embarque e nome.
  // Com todos os horários, o horário vira uma coluna a mais; com um horário escolhido, ele vai no título.
  const naVan = lista
    .filter((i) => i.tipo_ida === TIPOS_IDA.van && (!horario || i.horario_van_ida === horario))
    .sort((a, b) => pt(a.municipio_embarque, b.municipio_embarque) || pt(a.ponto_embarque, b.ponto_embarque) || porNome(a, b));
  const comHorario = !horario;
  const colunas = ['Nome completo', 'Município', 'Local de embarque', ...(comHorario ? ['Horário'] : [])];
  const celulas = (i: Inscricao) => [i.nome, i.municipio_embarque || '-', i.ponto_embarque || '-', ...(comHorario ? [periodoVan(i.horario_van_ida)] : [])];
  const vazias = colunas.slice(1).map(() => '');
  const excel = naVan.map(celulas);
  const linhas: Montado['linhas'] = [];
  const municipios = [...new Set(naVan.map((i) => i.municipio_embarque))];
  const blocos: BlocoRelatorio[] = municipios.map((m) => {
    const doMunicipio = naVan.filter((i) => i.municipio_embarque === m);
    const linhasBloco: BlocoRelatorio['linhas'] = [];
    for (const ponto of [...new Set(doMunicipio.map((i) => i.ponto_embarque))]) {
      const doPonto = doMunicipio.filter((i) => i.ponto_embarque === ponto);
      const titulo = `${m || 'Município não informado'} · ${ponto || 'Ponto não informado'} (${pessoas(doPonto.length)})`;
      linhas.push({ celulas: [titulo, ...vazias], grupo: true });
      linhasBloco.push({ celulas: [`${ponto || 'Ponto não informado'} (${pessoas(doPonto.length)})`, ...vazias], grupo: true });
      for (const i of doPonto) {
        linhas.push({ celulas: celulas(i) });
        linhasBloco.push({ celulas: celulas(i) });
      }
    }
    const secao = horario ? `Transporte · ${periodoVan(horario)}` : 'Transporte';
    return { secao, titulo: `${m || 'Município não informado'} (${pessoas(doMunicipio.length)})`, colunas, linhas: linhasBloco };
  });
  return {
    colunas,
    linhas,
    excel,
    numeros: [
      { rotulo: 'Pessoas de van', valor: naVan.length, tom: 'texto' },
      { rotulo: 'Municípios', valor: municipios.length, tom: 'neutro' },
      { rotulo: 'Locais de embarque', valor: new Set(naVan.map((i) => `${i.municipio_embarque}|${i.ponto_embarque}`)).size, tom: 'neutro' },
    ],
    blocos: blocos.length ? blocos : [{ secao: 'Transporte', titulo: 'Ninguém vai de van', colunas, linhas: [{ celulas: ['Nenhuma inscrição com van na ida', ...vazias] }] }],
  };
}

export default function Relatorios({ ctx }: { ctx: ContextoPainel }) {
  const { lista, erro, carregar, carregando, atualizadoEm } = usarInscricoes(ctx.evento?.id);
  const [escolhido, setEscolhido] = useState<IdRelatorio>('inscricao');
  const [soConfirmadas, setSoConfirmadas] = useState(false);
  const [horario, setHorario] = useState(''); // só no Transporte; vazio = todos
  const [gerandoPdf, setGerandoPdf] = useState(false);
  const [erroPdf, setErroPdf] = useState('');

  const base = useMemo(() => (lista ? (soConfirmadas ? lista.filter((i) => i.status === 'Confirmada') : ativas(lista)) : []), [lista, soConfirmadas]);
  const rel = RELATORIOS.find((r) => r.id === escolhido)!;
  const transporte = escolhido === 'transporte';
  const horarios = [...new Set((ctx.evento?.horarios_van ?? []).map((h) => h.hora))].sort();
  const dataEvento = ctx.evento?.data ?? '';
  const dados = useMemo(() => montar(escolhido, base, transporte ? horario : '', dataEvento), [escolhido, base, transporte, horario, dataEvento]);
  const tituloPdf = transporte && horario ? `${rel.titulo} · ${periodoVan(horario)}` : rel.titulo;

  if (erro && !lista) return <Aviso tipo="erro">{erro}</Aviso>;
  if (!lista) return <Carregando />;

  const nomeArquivo = (sufixo: string) => {
    const agora = new Date();
    const carimbo = `${agora.getFullYear()}${String(agora.getMonth() + 1).padStart(2, '0')}${String(agora.getDate()).padStart(2, '0')}-${String(agora.getHours()).padStart(2, '0')}${String(agora.getMinutes()).padStart(2, '0')}`;
    return `relatorio-${tituloPdf.replace(/\(.*\)/, '')}-${ctx.evento?.nome ?? 'evento'}`.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/gi, '-').toLowerCase() + `-${carimbo}${sufixo}`;
  };
  const contagem = soConfirmadas ? 'só inscrições confirmadas' : 'inscrições ativas (pendentes e confirmadas)';

  const exportarExcel = () =>
    baixarExcel(nomeArquivo('.xlsx'), [{
      nome: rel.titulo.slice(0, 31), cabecalho: dados.colunas, linhas: dados.excel,
      // Sem linhas de título, a ordem do Excel é a mesma das linhas com destaque.
      destaques: dados.linhas.filter((l) => !l.grupo).flatMap((l, n) => (l.destaque ? [n] : [])),
    }]);

  async function gerarPdf() {
    setGerandoPdf(true);
    setErroPdf('');
    try {
      const { gerarRelatorioPdf } = await import('./relatorioPdf');
      const aparencia = ctx.publico?.aparencia;
      const corPrimaria = aparencia?.cor_primaria ?? '#003366';
      const secundaria = aparencia?.cor_secundaria ?? '';
      await gerarRelatorioPdf({
        titulo: tituloPdf,
        app: aparencia?.nome_app ?? 'Mutirão',
        evento: ctx.evento?.nome ?? 'Evento',
        detalhes: ctx.evento ? `${dataISOparaBR(ctx.evento.data)} · ${ctx.evento.local}` : '',
        contagem,
        autor: ctx.sessao.nome,
        corPrimaria,
        corDestaque: secundaria && secundaria.toLowerCase() !== corPrimaria.toLowerCase() ? secundaria : '#E3B95B',
        logo: aparencia?.logo ?? '',
        numeros: dados.numeros,
        blocos: dados.blocos,
        paisagem: dados.colunas.length > 4,
        arquivo: nomeArquivo('.pdf'),
      });
    } catch (e) {
      console.error(e);
      setErroPdf('Não foi possível gerar o PDF. Tente de novo.');
    } finally {
      setGerandoPdf(false);
    }
  }

  return (
    <div className="space-y-4">
      {erro && <Aviso tipo="alerta">{erro} Mostrando os últimos dados carregados.</Aviso>}

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4" role="group" aria-label="Qual relatório">
        {RELATORIOS.map((r) => (
          <button key={r.id} type="button" aria-pressed={escolhido === r.id} onClick={() => setEscolhido(r.id)}
            className={cx(
              'rounded-2xl border p-4 text-left transition',
              escolhido === r.id ? 'border-primaria bg-primaria/5 ring-1 ring-primaria/30' : 'border-slate-200 bg-white hover:bg-slate-50',
            )}>
            <span className={cx('block font-bold', escolhido === r.id ? 'text-primaria' : 'text-slate-900')}>{r.titulo}</span>
            <span className="block text-sm text-slate-600">{r.descricao}</span>
          </button>
        ))}
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <div className="flex overflow-hidden rounded-xl border border-slate-200 bg-white" role="group" aria-label="O que contar">
          {[
            { v: false, rotulo: 'Ativas' },
            { v: true, rotulo: 'Só confirmadas' },
          ].map((o) => (
            <button key={o.rotulo} type="button" aria-pressed={soConfirmadas === o.v} onClick={() => setSoConfirmadas(o.v)}
              className={cx('min-h-11 px-4 font-semibold', soConfirmadas === o.v ? 'bg-primaria text-white' : 'text-slate-600 hover:bg-slate-50')}>
              {o.rotulo}
            </button>
          ))}
        </div>
        {transporte && horarios.length > 0 && (
          <div className="flex overflow-hidden rounded-xl border border-slate-200 bg-white" role="group" aria-label="Horário da van">
            {[{ v: '', rotulo: 'Todos os horários' }, ...horarios.map((h) => ({ v: h, rotulo: periodoVan(h) }))].map((o) => (
              <button key={o.v || 'todos'} type="button" aria-pressed={horario === o.v} onClick={() => setHorario(o.v)}
                className={cx('min-h-11 px-4 font-semibold', horario === o.v ? 'bg-primaria text-white' : 'text-slate-600 hover:bg-slate-50')}>
                {o.rotulo}
              </button>
            ))}
          </div>
        )}
        {atualizadoEm && <span className="text-sm text-slate-500">Atualizado às {horaCurta(atualizadoEm)}</span>}
        <span className="flex-1" />
        <Botao variante="secundario" onClick={carregar} carregando={carregando}><RefreshCw className="size-4" aria-hidden /> Atualizar</Botao>
        {ctx.pode('exportar') && (
          <>
            <Botao variante="secundario" onClick={exportarExcel}><Download className="size-4" aria-hidden /> Excel</Botao>
            <Botao variante="secundario" onClick={gerarPdf} carregando={gerandoPdf}><FileText className="size-4" aria-hidden /> Relatório PDF</Botao>
          </>
        )}
      </div>
      {erroPdf && <Aviso tipo="erro">{erroPdf}</Aviso>}

      <div className="flex flex-wrap gap-3">
        {dados.numeros.map((n) => (
          <div key={n.rotulo} className="min-w-36 rounded-xl border border-slate-200 bg-white px-4 py-3">
            <p className="text-sm font-medium text-slate-500">{n.rotulo}</p>
            <p className="font-destaque text-2xl font-extrabold tabular-nums text-slate-900">{n.valor}</p>
          </div>
        ))}
      </div>

      {dados.linhas.length === 0 ? (
        <Aviso tipo="info">{escolhido === 'transporte' ? 'Ninguém vai de van com esse filtro.' : 'Nenhuma inscrição com esse filtro.'}</Aviso>
      ) : (
        <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white">
          <table className="w-full text-left">
            <thead className="bg-slate-50 text-sm text-slate-600">
              <tr>
                {dados.colunas.map((c) => <th key={c} scope="col" className="px-4 py-3 font-semibold">{c}</th>)}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {dados.linhas.map((l, n) =>
                l.grupo ? (
                  <tr key={n} className="bg-primaria/5">
                    <th scope="colgroup" colSpan={dados.colunas.length} className="px-4 py-2 font-bold text-primaria">{l.celulas[0]}</th>
                  </tr>
                ) : (
                  <tr key={n} className={cx(l.destaque && 'bg-yellow-200')}>
                    {l.celulas.map((c, k) => (
                      <td key={k} className={cx('px-4 py-2.5', k === 0 ? 'min-w-48 font-semibold text-slate-900' : 'whitespace-nowrap text-slate-700')}>{c}</td>
                    ))}
                  </tr>
                ),
              )}
            </tbody>
          </table>
        </div>
      )}
      <p className="text-sm text-slate-500">
        Lista em ordem alfabética, com {contagem}.
        {escolhido === 'conferencia' && ' Idade calculada na data do evento. Em amarelo: 18 anos ou menos.'}
        {(escolhido === 'inscricao' || escolhido === 'conferencia') && !ctx.pode('ver_dados_pessoais') &&
          ' Seu perfil vê CPF e data de nascimento parcialmente escondidos (e por isso sem a idade).'}
      </p>
    </div>
  );
}
