// Consultar inscrições: escolhe uma equipe e vê quem se inscreveu nela, com o pastor de cada pessoa.
// O servidor manda só nome, equipe, pastor e contato do pastor (das inscrições ativas).
// "Todas as equipes" de uma vez: só o perfil Administrador.

import { useCallback, useEffect, useMemo, useState } from 'react';
import { ArrowLeft, ArrowRight, Download, FileText, MessageCircle, RefreshCw } from 'lucide-react';
import { DEMAIS_VAZIO, PERFIL_ADMIN } from '../../shared/tipos';
import { dataISOparaBR, somenteDigitos } from '../../shared/validacao';
import { chamar, mensagemDe } from '../api';
import { Aviso, Botao, Campo, Carregando, Cartao, Selecao } from '../components/ui';
import type { ContextoPainel } from './Painel';
import { baixarExcel } from './comum';

interface Pessoa {
  nome: string;
  equipe: string;
  pastor: string;
  celular_pastor: string;
}

interface Resposta {
  contagem: Record<string, number>; // chave "" = sem equipe
  pessoas: Pessoa[];
}

const SEM_EQUIPE = 'Sem equipe (será encaminhado)';
const TODAS = '__todas__';
const SEM = '__sem__'; // valor do seletor para "sem equipe"
const equipeDe = (p: Pessoa) => p.equipe || SEM_EQUIPE;
const nomeDaEscolha = (v: string) => (v === TODAS ? 'Todas as equipes' : v === SEM ? SEM_EQUIPE : v);
const porNome = (a: Pessoa, b: Pessoa) => a.nome.localeCompare(b.nome, 'pt-BR');

/** Link do WhatsApp do pastor (só para celulares com DDD). */
function linkWhatsApp(telefone: string) {
  const d = somenteDigitos(telefone);
  return d.length === 10 || d.length === 11 ? `https://wa.me/55${d}` : '';
}

function Contato({ telefone }: { telefone: string }) {
  const link = linkWhatsApp(telefone);
  if (!telefone) return <span className="text-slate-400">—</span>;
  if (!link) return <span>{telefone}</span>;
  return (
    <a href={link} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-10 items-center gap-1.5 font-semibold text-secundaria hover:underline">
      <MessageCircle className="size-4" aria-hidden /> {telefone}
    </a>
  );
}

export default function Consultar({ ctx }: { ctx: ContextoPainel }) {
  const eventoId = ctx.evento?.id;
  const souAdmin = ctx.sessao.perfil === PERFIL_ADMIN;
  const [contagem, setContagem] = useState<Record<string, number> | null>(null);
  const [pessoas, setPessoas] = useState<Pessoa[]>([]);
  const [erro, setErro] = useState('');
  const [carregando, setCarregando] = useState(false);
  const [escolha, setEscolha] = useState('');
  const [erroEscolha, setErroEscolha] = useState('');
  const [aberta, setAberta] = useState<string | null>(null); // escolha aberta na tabela
  const [gerandoPdf, setGerandoPdf] = useState(false);
  const [erroPdf, setErroPdf] = useState('');

  /** Busca a contagem (e, se houver escolha, as pessoas dela). */
  const buscar = useCallback(
    async (alvo: string | null) => {
      if (!eventoId) return false;
      setCarregando(true);
      setErro('');
      try {
        const filtro = alvo === null ? '' : alvo === TODAS ? '&todas=1' : `&equipe=${encodeURIComponent(alvo === SEM ? '' : alvo)}`;
        const r = await chamar<Resposta>('GET', `/admin/consulta?evento_id=${encodeURIComponent(eventoId)}${filtro}`);
        setContagem(r.contagem);
        setPessoas(r.pessoas);
        return true;
      } catch (e) {
        setErro(mensagemDe(e));
        return false;
      } finally {
        setCarregando(false);
      }
    },
    [eventoId],
  );

  useEffect(() => {
    setContagem(null);
    setAberta(null);
    setEscolha('');
    buscar(null);
  }, [buscar]);

  // Todas as equipes da lista do painel, mais as que aparecem nas inscrições, com a quantidade de cada.
  const equipes = useMemo(() => {
    const m = new Map<string, number>();
    for (const e of ctx.publico?.listas.equipe ?? []) m.set(e, 0);
    for (const [e, n] of Object.entries(contagem ?? {})) m.set(e || SEM, (m.get(e || SEM) ?? 0) + n);
    return [...m.entries()].sort((a, b) => (a[0] === SEM ? 1 : b[0] === SEM ? -1 : a[0].localeCompare(b[0], 'pt-BR')));
  }, [ctx.publico, contagem]);
  const total = Object.values(contagem ?? {}).reduce((s, n) => s + n, 0);

  const ordenadas = useMemo(
    () => [...pessoas].sort((a, b) => (aberta === TODAS ? equipeDe(a).localeCompare(equipeDe(b), 'pt-BR') : 0) || porNome(a, b)),
    [pessoas, aberta],
  );

  if (erro && !contagem) return <Aviso tipo="erro">{erro}</Aviso>;
  if (!contagem) return <Carregando />;

  async function avancar() {
    if (!escolha) {
      setErroEscolha('Escolha uma equipe');
      return;
    }
    setErroEscolha('');
    setErroPdf('');
    if (await buscar(escolha)) setAberta(escolha);
  }

  // ------------------------------------------------ passo 1: escolher a equipe
  if (aberta === null) {
    return (
      <Cartao className="max-w-xl space-y-5 !rounded-2xl !bg-white">
        <div>
          <h2 className="text-xl font-bold">Qual equipe você quer consultar?</h2>
          <p className="text-slate-600">Aparecem as inscrições ativas (pendentes e confirmadas) de {ctx.evento?.nome}.</p>
        </div>
        {erro && <Aviso tipo="erro">{erro}</Aviso>}
        <Campo rotulo="Equipe" erro={erroEscolha} id="cons-equipe">
          <Selecao id="cons-equipe" value={escolha} erro={!!erroEscolha}
            onChange={(e) => { setEscolha(e.target.value); setErroEscolha(''); }}>
            <option value="">Toque para escolher</option>
            {souAdmin && <option value={TODAS}>Todas as equipes ({total})</option>}
            {equipes.map(([nome, n]) => (
              <option key={nome} value={nome}>{nomeDaEscolha(nome)} ({n})</option>
            ))}
          </Selecao>
        </Campo>
        <Botao grande onClick={avancar} carregando={carregando}>
          Avançar <ArrowRight className="size-5" aria-hidden />
        </Botao>
      </Cartao>
    );
  }

  // ------------------------------------------------ passo 2: tabela
  const titulo = nomeDaEscolha(aberta);
  const todas = aberta === TODAS;
  const nomeArquivo = (sufixo: string) =>
    `consulta-${titulo}`.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/gi, '-').toLowerCase() + sufixo;

  const exportarExcel = () =>
    baixarExcel(nomeArquivo('.xlsx'), [
      {
        nome: titulo.replace(/[\\/:*?[\]]/g, '-').slice(0, 31),
        cabecalho: ['Nome completo', 'Equipe', 'Nome do pastor', 'Contato do pastor'],
        linhas: ordenadas.map((p) => [p.nome, equipeDe(p), p.pastor, p.celular_pastor]),
      },
    ]);

  async function gerarPdf() {
    setGerandoPdf(true);
    setErroPdf('');
    try {
      const { gerarRelatorioPdf } = await import('./relatorioPdf');
      const aparencia = ctx.publico?.aparencia;
      const corPrimaria = aparencia?.cor_primaria ?? '#003366';
      const secundaria = aparencia?.cor_secundaria ?? '';
      const demais = ctx.evento?.demais_localidades ?? DEMAIS_VAZIO;
      const regiao = ctx.evento?.regiao || 'Grande Vitória';
      // Todas as equipes: uma tabela por equipe (a equipe vai no título). Uma equipe: a tabela da tela.
      const grupos = todas
        ? [...new Set(ordenadas.map(equipeDe))].map((e) => ({ equipe: e, lista: ordenadas.filter((p) => equipeDe(p) === e) }))
        : [{ equipe: titulo, lista: ordenadas }];
      const agora = new Date();
      const carimbo = `${agora.getFullYear()}${String(agora.getMonth() + 1).padStart(2, '0')}${String(agora.getDate()).padStart(2, '0')}-${String(agora.getHours()).padStart(2, '0')}${String(agora.getMinutes()).padStart(2, '0')}`;
      await gerarRelatorioPdf({
        titulo: 'Inscrições por equipe',
        app: aparencia?.nome_app ?? 'Mutirão',
        evento: ctx.evento?.nome ?? 'Evento',
        detalhes: ctx.evento ? `${dataISOparaBR(ctx.evento.data)} · ${ctx.evento.local}` : '',
        contagem: `inscrições ativas (pendentes e confirmadas) · ${titulo}`,
        autor: ctx.sessao.nome,
        corPrimaria,
        corDestaque: secundaria && secundaria.toLowerCase() !== corPrimaria.toLowerCase() ? secundaria : '#E3B95B',
        logo: aparencia?.logo ?? '',
        // Todas as equipes: os mesmos totais do Resumo (com as demais localidades) + quantas equipes têm inscritos.
        // Uma equipe só: as demais localidades não são divididas por equipe, então fica só a contagem dela.
        numeros: todas
          ? [
              { rotulo: 'Total de inscritos', valor: ordenadas.length + demais.total, tom: 'texto' },
              { rotulo: `Total ${regiao}`, valor: ordenadas.length, tom: 'sucesso' },
              { rotulo: 'Total demais localidades', valor: demais.total, tom: 'aviso' },
              { rotulo: 'Total de equipes', valor: grupos.length, tom: 'neutro' },
            ]
          : [{ rotulo: 'Pessoas inscritas', valor: ordenadas.length, tom: 'texto' }],
        blocos: grupos.map((g) => ({
          secao: todas ? 'Equipes' : 'Equipe',
          titulo: `${g.equipe} (${g.lista.length} ${g.lista.length === 1 ? 'pessoa' : 'pessoas'})`,
          colunas: todas ? ['Nome completo', 'Nome do pastor', 'Contato do pastor'] : ['Nome completo', 'Equipe', 'Nome do pastor', 'Contato do pastor'],
          linhas: g.lista.length
            ? g.lista.map((p) => ({
                celulas: todas ? [p.nome, p.pastor || '-', p.celular_pastor || '-'] : [p.nome, equipeDe(p), p.pastor || '-', p.celular_pastor || '-'],
              }))
            : [{ celulas: ['Ninguém se inscreveu nesta equipe até agora', '', '', ''].slice(0, todas ? 3 : 4) }],
        })),
        arquivo: nomeArquivo(`-${carimbo}.pdf`),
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
      <div className="flex flex-wrap items-center gap-2">
        <Botao variante="secundario" onClick={() => { setAberta(null); buscar(null); }}>
          <ArrowLeft className="size-4" aria-hidden /> Trocar equipe
        </Botao>
        <span className="flex-1" />
        <Botao variante="secundario" onClick={() => buscar(aberta)} carregando={carregando}>
          <RefreshCw className="size-4" aria-hidden /> Atualizar
        </Botao>
        {ctx.pode('exportar') && (
          <>
            <Botao variante="secundario" onClick={exportarExcel} disabled={!ordenadas.length}>
              <Download className="size-4" aria-hidden /> Excel
            </Botao>
            <Botao variante="secundario" onClick={gerarPdf} carregando={gerandoPdf}>
              <FileText className="size-4" aria-hidden /> Relatório PDF
            </Botao>
          </>
        )}
      </div>
      {erro && <Aviso tipo="alerta">{erro} Mostrando os últimos dados carregados.</Aviso>}
      {erroPdf && <Aviso tipo="erro">{erroPdf}</Aviso>}

      <div>
        <h2 className="text-xl font-bold text-slate-900">{titulo}</h2>
        <p className="text-slate-600">{ordenadas.length} {ordenadas.length === 1 ? 'pessoa inscrita' : 'pessoas inscritas'}</p>
      </div>

      {ordenadas.length === 0 ? (
        <Aviso tipo="info">Ninguém se inscreveu nesta equipe até agora.</Aviso>
      ) : (
        <>
          {/* Celular: um cartão por pessoa */}
          <ul className="space-y-2.5 sm:hidden">
            {ordenadas.map((p, i) => (
              <li key={i} className="rounded-2xl border border-slate-200 bg-white p-4">
                <p className="font-bold text-slate-900">{p.nome}</p>
                {todas && <p className="text-sm text-slate-600">{equipeDe(p)}</p>}
                <p className="mt-2 text-sm text-slate-500">Pastor</p>
                <p className="text-slate-800">{p.pastor || '—'}</p>
                <Contato telefone={p.celular_pastor} />
              </li>
            ))}
          </ul>

          {/* Computador e tablet: tabela */}
          <div className="hidden overflow-x-auto rounded-2xl border border-slate-200 bg-white sm:block">
            <table className="w-full text-left">
              <thead className="bg-slate-50 text-sm text-slate-600">
                <tr>
                  <th className="px-4 py-3">Nome completo</th>
                  <th className="px-4 py-3">Equipe</th>
                  <th className="px-4 py-3">Nome do pastor</th>
                  <th className="px-4 py-3">Contato do pastor</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {ordenadas.map((p, i) => (
                  <tr key={i} className="even:bg-slate-50/60">
                    <td className="px-4 py-2.5 font-semibold text-slate-900">{p.nome}</td>
                    <td className="px-4 py-2.5 text-slate-700">{equipeDe(p)}</td>
                    <td className="px-4 py-2.5 text-slate-700">{p.pastor || '—'}</td>
                    <td className="whitespace-nowrap px-4 py-2.5"><Contato telefone={p.celular_pastor} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </div>
  );
}
