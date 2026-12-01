import { useMemo, useState } from 'react';
import { ChevronDown, Download, MessageCircle, RefreshCw, Search } from 'lucide-react';
import { STATUS, TIPOS_IDA, type Inscricao } from '../../shared/tipos';
import { somenteDigitos } from '../../shared/validacao';
import { chamar, mensagemDe } from '../api';
import { Aviso, Botao, Carregando, Entrada, Selecao, Selo } from '../components/ui';
import type { ContextoPainel } from './Painel';
import type { CampoExtra } from '../../shared/campos';
import { baixarExcel, horaCurta, usarInscricoes } from './comum';

const SEM_EQUIPE = '__sem__';

export function idaResumida(i: Inscricao) {
  if (i.tipo_ida === TIPOS_IDA.van) return `Van sexta ${i.horario_van_ida} • ${i.municipio_embarque} • ${i.ponto_embarque}`;
  if (i.tipo_ida === TIPOS_IDA.propriaSabado) return 'Carro próprio sábado (antes das 07h)';
  return `Carro próprio sexta • ${i.chegada.replace('Chegarei sexta-feira ', '')}`;
}

export const COLUNAS_EXCEL: [string, (i: Inscricao) => string][] = [
  ['Status', (i) => i.status],
  ['Nome', (i) => i.nome],
  ['Sexo', (i) => i.sexo],
  ['WhatsApp', (i) => i.whatsapp],
  ['CPF', (i) => i.cpf],
  ['Nascimento', (i) => i.nascimento],
  ['Voluntário', (i) => i.voluntario],
  ['Equipe', (i) => i.equipe],
  ['Igreja', (i) => i.igreja],
  ['Município da igreja', (i) => i.municipio_igreja],
  ['Pastor', (i) => i.pastor],
  ['Celular do pastor', (i) => i.celular_pastor],
  ['Função na igreja', (i) => i.funcao_igreja],
  ['Ida', (i) => i.tipo_ida],
  ['Horário van ida', (i) => i.horario_van_ida],
  ['Município embarque', (i) => i.municipio_embarque],
  ['Ponto embarque', (i) => i.ponto_embarque],
  ['Chegada', (i) => i.chegada],
  ['Dia chegada', (i) => i.dia_chegada],
  ['Volta de van', (i) => i.volta_van],
  ['Município desembarque', (i) => i.municipio_desembarque],
  ['Habilidades', (i) => i.habilidades],
  ['Outra habilidade', (i) => i.outra_habilidade],
  ['Van ida', (i) => i.van_ida],
  ['Van volta', (i) => i.van_volta],
  ['Observação', (i) => i.observacao_admin],
  ['Inscrito em', (i) => i.criado_em],
  ['Atualizado em', (i) => i.atualizado_em],
];

/** Perguntas extras do evento, incluindo as escondidas (para não sumir resposta antiga). */
export function extrasDoPainel(ctx: ContextoPainel): CampoExtra[] {
  return (ctx.publico?.campos ?? []).filter((c) => !c.evento_id || c.evento_id === ctx.evento?.id);
}

export default function Inscricoes({ ctx }: { ctx: ContextoPainel }) {
  const { lista, setLista, erro, carregar, carregando, atualizadoEm } = usarInscricoes(ctx.evento?.id);
  const [equipe, setEquipe] = useState('');
  const [status, setStatus] = useState('ativas');
  const [busca, setBusca] = useState('');
  const [aberta, setAberta] = useState('');
  const [erroAcao, setErroAcao] = useState('');
  const podeEditar = ctx.pode('editar_inscricoes');

  const equipes = useMemo(() => {
    const daLista = ctx.publico?.listas.equipe ?? [];
    const usadas = (lista ?? []).map((i) => i.equipe).filter(Boolean);
    return [...new Set([...daLista, ...usadas])];
  }, [ctx.publico, lista]);

  const filtradas = useMemo(() => {
    if (!lista) return [];
    const termo = busca.trim().toUpperCase();
    return lista
      .filter((i) => (status === 'ativas' ? i.status !== 'Cancelada' && i.status !== 'Recusada' : status === 'todas' || i.status === status))
      .filter((i) => !equipe || (equipe === SEM_EQUIPE ? !i.equipe : i.equipe === equipe))
      .filter((i) => !termo || i.nome.includes(termo) || i.igreja.includes(termo) || somenteDigitos(i.whatsapp).includes(somenteDigitos(termo) || '§'))
      .sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'));
  }, [lista, busca, status, equipe]);

  async function mudarStatus(i: Inscricao, novo: string) {
    setErroAcao('');
    const anterior = i.status;
    setLista((l) => l?.map((x) => (x.id === i.id ? { ...x, status: novo as Inscricao['status'] } : x)) ?? l);
    try {
      await chamar('PATCH', '/admin/inscricoes', { alteracoes: [{ id: i.id, status: novo }] }, true);
    } catch (e) {
      setLista((l) => l?.map((x) => (x.id === i.id ? { ...x, status: anterior } : x)) ?? l);
      setErroAcao(mensagemDe(e));
    }
  }

  const extras = extrasDoPainel(ctx);
  const colunas: [string, (i: Inscricao) => string][] = [...COLUNAS_EXCEL, ...extras.map((c) => [c.rotulo, (i: Inscricao) => i[c.chave] ?? ''] as [string, (i: Inscricao) => string])];
  const exportar = () =>
    baixarExcel(`inscricoes-${ctx.evento?.nome ?? 'evento'}.xlsx`, [
      { nome: 'Inscrições', cabecalho: colunas.map(([c]) => c), linhas: filtradas.map((i) => colunas.map(([, f]) => f(i))) },
    ]);

  if (erro && !lista) return <Aviso tipo="erro">{erro}</Aviso>;
  if (!lista) return <Carregando />;

  return (
    <div className="space-y-4">
      <div className="grid gap-3 rounded-2xl border border-slate-200 bg-white p-3 sm:grid-cols-2 lg:grid-cols-4">
        <div className="sm:col-span-2 lg:col-span-1">
          <label htmlFor="feq" className="mb-1 block text-sm font-semibold text-slate-600">Qual equipe quer ver?</label>
          <Selecao id="feq" value={equipe} onChange={(e) => setEquipe(e.target.value)}>
            <option value="">Todas as equipes</option>
            <option value={SEM_EQUIPE}>Sem equipe (novos voluntários)</option>
            {equipes.map((e) => <option key={e}>{e}</option>)}
          </Selecao>
        </div>
        <div>
          <label htmlFor="fst" className="mb-1 block text-sm font-semibold text-slate-600">Situação</label>
          <Selecao id="fst" value={status} onChange={(e) => setStatus(e.target.value)}>
            <option value="ativas">Pendentes e confirmadas</option>
            <option value="todas">Todas</option>
            {STATUS.map((s) => <option key={s}>{s}</option>)}
          </Selecao>
        </div>
        <div className="sm:col-span-2 lg:col-span-2">
          <label htmlFor="fbu" className="mb-1 block text-sm font-semibold text-slate-600">Buscar</label>
          <div className="relative">
            <Search className="pointer-events-none absolute top-1/2 left-4 size-5 -translate-y-1/2 text-slate-400" aria-hidden />
            <Entrada id="fbu" className="pl-11" value={busca} onChange={(e) => setBusca(e.target.value)} placeholder="Nome, igreja ou telefone" />
          </div>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <p className="mr-auto font-semibold text-slate-700">{filtradas.length} {filtradas.length === 1 ? 'pessoa' : 'pessoas'}</p>
        {atualizadoEm && <span className="text-sm text-slate-500">Atualiza sozinho • {horaCurta(atualizadoEm)}</span>}
        <Botao variante="secundario" onClick={carregar} carregando={carregando}>
          <RefreshCw className="size-4" aria-hidden /> Atualizar
        </Botao>
        {ctx.pode('exportar') && (
          <Botao variante="secundario" onClick={exportar}>
            <Download className="size-4" aria-hidden /> Baixar Excel
          </Botao>
        )}
      </div>
      {erro && <Aviso tipo="alerta">{erro}</Aviso>}
      {erroAcao && <Aviso tipo="erro">{erroAcao}</Aviso>}

      {filtradas.length === 0 ? (
        <Aviso tipo="info">Nenhuma inscrição com esses filtros.</Aviso>
      ) : (
        <ul className="space-y-2.5">
          {filtradas.map((i) => {
            const aberto = aberta === i.id;
            const wa = somenteDigitos(i.whatsapp);
            return (
              <li key={i.id} className="rounded-2xl border border-slate-200 bg-white">
                <div className="flex flex-wrap items-center gap-3 p-4">
                  <button type="button" onClick={() => setAberta(aberto ? '' : i.id)} className="min-w-0 flex-1 text-left" aria-expanded={aberto}>
                    <p className="flex items-center gap-2 font-bold text-slate-900">
                      <span className="truncate">{i.nome}</span>
                      <ChevronDown className={`size-4 shrink-0 text-slate-400 transition ${aberto ? 'rotate-180' : ''}`} aria-hidden />
                    </p>
                    <p className="truncate text-sm text-slate-600">{i.equipe || 'Sem equipe'} • {i.igreja} ({i.municipio_igreja})</p>
                    <p className="truncate text-sm text-slate-500">{idaResumida(i)}</p>
                  </button>
                  <div className="flex items-center gap-2">
                    {wa && (
                      <a href={`https://wa.me/55${wa}`} target="_blank" rel="noopener noreferrer" aria-label={`WhatsApp de ${i.nome}`}
                        className="flex size-11 items-center justify-center rounded-xl text-[#1f9d55] hover:bg-emerald-50">
                        <MessageCircle className="size-5" aria-hidden />
                      </a>
                    )}
                    {podeEditar ? (
                      <Selecao aria-label="Situação" value={i.status} onChange={(e) => mudarStatus(i, e.target.value)} className="!min-h-11 !w-auto !py-1.5 !text-base">
                        {STATUS.map((s) => <option key={s}>{s}</option>)}
                      </Selecao>
                    ) : (
                      <Selo status={i.status} />
                    )}
                  </div>
                </div>
                {aberto && (
                  <dl className="grid gap-x-6 gap-y-2 border-t border-slate-100 p-4 text-sm sm:grid-cols-2">
                    {[
                      ['WhatsApp', i.whatsapp], ['Sexo', i.sexo], ['CPF', i.cpf], ['Nascimento', i.nascimento],
                      ['Pastor', `${i.pastor} • ${i.celular_pastor}`], ['Função na igreja', i.funcao_igreja],
                      ['Chegada', i.chegada], ['Volta de van', i.volta_van === 'Sim' ? `Sim • ${i.municipio_desembarque}` : i.volta_van],
                      ['Habilidades', [i.habilidades, i.outra_habilidade].filter(Boolean).join(' • ')],
                      ...extras.map((c) => [c.rotulo, i[c.chave] ?? '']),
                      ['Inscrito em', i.criado_em], ['Atualizado em', i.atualizado_em],
                    ]
                      .filter(([, v]) => v)
                      .map(([k, v]) => (
                        <div key={k}>
                          <dt className="text-slate-500">{k}</dt>
                          <dd className="font-medium text-slate-800">{v}</dd>
                        </div>
                      ))}
                  </dl>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
