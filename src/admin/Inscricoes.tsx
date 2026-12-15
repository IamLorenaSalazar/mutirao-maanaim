import { useMemo, useState } from 'react';
import { ChevronDown, Download, MessageCircle, Pencil, RefreshCw, Save, Search, UserPlus } from 'lucide-react';
import { CHEGADAS_SEXTA, PERFIL_ADMIN, STATUS, TIPOS_IDA, type Inscricao } from '../../shared/tipos';
import { NovaInscricao } from './NovaInscricao';
import { somenteDigitos } from '../../shared/validacao';
import { chamar, ErroApi, mensagemDe } from '../api';
import { Aviso, Botao, Campo, Carregando, Entrada, Selecao, Selo } from '../components/ui';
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

/** Formulário da organização para corrigir equipe e transporte de ida de uma inscrição. */
function EditorIda({ i, ctx, aoSalvar, aoCancelar }: {
  i: Inscricao; ctx: ContextoPainel; aoSalvar: (nova: Inscricao) => void; aoCancelar: () => void;
}) {
  const [d, setD] = useState({
    equipe: i.equipe, tipo_ida: i.tipo_ida, horario_van_ida: i.horario_van_ida,
    municipio_embarque: i.municipio_embarque, ponto_embarque: i.ponto_embarque, chegada: i.chegada,
  });
  const [erros, setErros] = useState<Record<string, string>>({});
  const [erro, setErro] = useState('');
  const [salvando, setSalvando] = useState(false);
  const mudar = (k: keyof typeof d, v: string) => setD((x) => ({ ...x, [k]: v }));

  const equipes = [...new Set([...(ctx.publico?.listas.equipe ?? []), i.equipe].filter(Boolean))];
  const horarios = ctx.evento?.horarios_van ?? [];
  // Pontos ativos + o ponto em que a pessoa já estava (mesmo se foi desativado).
  const pontos = [...(ctx.publico?.pontos ?? [])];
  if (i.municipio_embarque && !pontos.some((p) => p.municipio === i.municipio_embarque && p.nome === i.ponto_embarque)) {
    pontos.push({ municipio: i.municipio_embarque, nome: i.ponto_embarque, ativo: false });
  }
  const municipios = [...new Set(pontos.map((p) => p.municipio))];
  const pontosDoMunicipio = pontos.filter((p) => p.municipio === d.municipio_embarque);
  const vaiDeVan = d.tipo_ida === TIPOS_IDA.van;
  const perdeVan = !!i.van_ida && (d.tipo_ida !== i.tipo_ida || d.horario_van_ida !== i.horario_van_ida);

  async function salvar() {
    setSalvando(true);
    setErro('');
    setErros({});
    try {
      aoSalvar(await chamar<Inscricao>('PUT', '/admin/inscricoes/dados', { id: i.id, dados: d }));
    } catch (e) {
      if (e instanceof ErroApi) setErros(e.campos);
      setErro(mensagemDe(e));
    } finally {
      setSalvando(false);
    }
  }

  return (
    <div className="space-y-4 border-t border-slate-100 bg-slate-50 p-4">
      <h4 className="font-bold text-slate-900">Alterar equipe e transporte</h4>
      <div className="grid gap-4 sm:grid-cols-2">
        <Campo rotulo="Equipe" id={`ed-eq-${i.id}`} erro={erros.equipe}>
          <Selecao id={`ed-eq-${i.id}`} value={d.equipe} onChange={(e) => mudar('equipe', e.target.value)}>
            <option value="">Sem equipe (será encaminhado)</option>
            {equipes.map((e) => <option key={e}>{e}</option>)}
          </Selecao>
        </Campo>
        <Campo rotulo="Como vai chegar" id={`ed-ida-${i.id}`} erro={erros.tipo_ida}>
          <Selecao id={`ed-ida-${i.id}`} value={d.tipo_ida} onChange={(e) => mudar('tipo_ida', e.target.value)}>
            {!d.tipo_ida && <option value="">Escolha</option>}
            {Object.values(TIPOS_IDA).map((t) => <option key={t}>{t}</option>)}
          </Selecao>
        </Campo>
        {vaiDeVan && (
          <>
            <Campo rotulo="Horário da van" id={`ed-hr-${i.id}`} erro={erros.horario_van_ida}>
              <Selecao id={`ed-hr-${i.id}`} value={d.horario_van_ida} onChange={(e) => mudar('horario_van_ida', e.target.value)}>
                <option value="">Escolha</option>
                {horarios.map((h) => <option key={h.hora} value={h.hora}>Sexta às {h.hora}</option>)}
              </Selecao>
            </Campo>
            <Campo rotulo="Município de embarque" id={`ed-mu-${i.id}`} erro={erros.municipio_embarque}>
              <Selecao id={`ed-mu-${i.id}`} value={d.municipio_embarque}
                onChange={(e) => setD((x) => ({ ...x, municipio_embarque: e.target.value, ponto_embarque: '' }))}>
                <option value="">Escolha</option>
                {municipios.map((m) => <option key={m}>{m}</option>)}
              </Selecao>
            </Campo>
            <Campo rotulo="Ponto de embarque" id={`ed-po-${i.id}`} erro={erros.ponto_embarque}>
              <Selecao id={`ed-po-${i.id}`} value={d.ponto_embarque} onChange={(e) => mudar('ponto_embarque', e.target.value)} disabled={!d.municipio_embarque}>
                <option value="">{d.municipio_embarque ? 'Escolha' : 'Escolha o município antes'}</option>
                {pontosDoMunicipio.map((p) => <option key={p.nome} value={p.nome}>{p.nome}{p.ativo ? '' : ' (desativado)'}</option>)}
              </Selecao>
            </Campo>
          </>
        )}
        {d.tipo_ida === TIPOS_IDA.propriaSexta && (
          <Campo rotulo="Horário de chegada" id={`ed-ch-${i.id}`} erro={erros.chegada}>
            <Selecao id={`ed-ch-${i.id}`} value={d.chegada} onChange={(e) => mudar('chegada', e.target.value)}>
              <option value="">Escolha</option>
              {CHEGADAS_SEXTA.map((c) => <option key={c} value={c}>{c.replace('Chegarei ', '')}</option>)}
            </Selecao>
          </Campo>
        )}
      </div>
      {perdeVan && <Aviso tipo="alerta">A pessoa estava na van {i.van_ida} da ida. Ao salvar, ela sai dessa van e precisa ser organizada de novo no menu Vans.</Aviso>}
      {erro && <Aviso tipo="erro">{erro}</Aviso>}
      <div className="flex flex-col gap-2 sm:flex-row">
        <Botao onClick={salvar} carregando={salvando}><Save className="size-4" aria-hidden /> Salvar alterações</Botao>
        <Botao variante="fantasma" onClick={aoCancelar} disabled={salvando}>Cancelar</Botao>
      </div>
    </div>
  );
}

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
  const [editando, setEditando] = useState('');
  const [salvo, setSalvo] = useState('');
  const [criando, setCriando] = useState(false);
  const [criada, setCriada] = useState('');
  const souAdmin = ctx.sessao.perfil === PERFIL_ADMIN;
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
        {souAdmin && !criando && (
          <Botao onClick={() => { setCriando(true); setCriada(''); }}>
            <UserPlus className="size-4" aria-hidden /> Nova inscrição
          </Botao>
        )}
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
      {criada && <Aviso tipo="sucesso">Inscrição de {criada} salva na planilha, como Pendente.</Aviso>}
      {souAdmin && criando && (
        <NovaInscricao ctx={ctx} aoFechar={() => setCriando(false)}
          aoCriar={(nova) => {
            setLista((l) => (l ? [...l.filter((x) => x.id !== nova.id), nova] : l));
            setCriando(false);
            setCriada(nova.nome);
            setBusca(nova.nome);
          }} />
      )}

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
                {aberto && podeEditar && editando !== i.id && (
                  <div className="border-t border-slate-100 px-4 py-3">
                    {salvo === i.id && <p className="mb-2 text-sm font-semibold text-emerald-700">Alterações salvas na planilha.</p>}
                    <Botao variante="secundario" onClick={() => { setEditando(i.id); setSalvo(''); }}>
                      <Pencil className="size-4" aria-hidden /> Alterar equipe e transporte
                    </Botao>
                  </div>
                )}
                {aberto && podeEditar && editando === i.id && (
                  <EditorIda i={i} ctx={ctx} aoCancelar={() => setEditando('')}
                    aoSalvar={(nova) => {
                      setLista((l) => l?.map((x) => (x.id === i.id ? { ...x, ...nova } : x)) ?? l);
                      setEditando('');
                      setSalvo(i.id);
                    }} />
                )}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
