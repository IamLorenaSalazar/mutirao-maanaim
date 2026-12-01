import { useEffect, useMemo, useState } from 'react';
import { Download, RefreshCw, Save } from 'lucide-react';
import { TIPOS_IDA, type Inscricao } from '../../shared/tipos';
import { chamar, mensagemDe } from '../api';
import { Aviso, Botao, Carregando, cx, Entrada } from '../components/ui';
import type { ContextoPainel } from './Painel';
import { ativas, baixarExcel, usarInscricoes } from './comum';

type Modo = 'ida' | 'volta';

const ordenar = (a: Inscricao, b: Inscricao, modo: Modo) => {
  const va = (modo === 'ida' ? a.van_ida : a.van_volta) || '~';
  const vb = (modo === 'ida' ? b.van_ida : b.van_volta) || '~';
  return (
    va.localeCompare(vb, 'pt-BR', { numeric: true }) ||
    (modo === 'ida' ? a.municipio_embarque : a.municipio_desembarque).localeCompare(modo === 'ida' ? b.municipio_embarque : b.municipio_desembarque, 'pt-BR') ||
    (modo === 'ida' ? a.ponto_embarque.localeCompare(b.ponto_embarque, 'pt-BR') : 0) ||
    a.nome.localeCompare(b.nome, 'pt-BR')
  );
};

export default function Vans({ ctx }: { ctx: ContextoPainel }) {
  // Sem atualização automática aqui, para não atrapalhar quem está organizando.
  const { lista, erro, carregar, carregando } = usarInscricoes(ctx.evento?.id, false);
  const [modo, setModo] = useState<Modo>('ida');
  const [horario, setHorario] = useState('');
  const [edicoes, setEdicoes] = useState<Record<string, string>>({});
  const [salvando, setSalvando] = useState(false);
  const [mensagem, setMensagem] = useState<{ tipo: 'sucesso' | 'erro'; texto: string } | null>(null);
  const podeEditar = ctx.pode('editar_vans');
  const lugares = ctx.evento?.lugares_van ?? 14;

  const horarios = useMemo(() => {
    const doEvento = ctx.evento?.horarios_van.map((h) => h.hora) ?? [];
    const usados = (lista ?? []).map((i) => i.horario_van_ida).filter(Boolean);
    return [...new Set([...doEvento, ...usados])].sort();
  }, [ctx.evento, lista]);

  useEffect(() => {
    if (!horario && horarios.length) setHorario(horarios[0]);
  }, [horarios, horario]);

  const campo = modo === 'ida' ? 'van_ida' : 'van_volta';
  const valorVan = (i: Inscricao) => edicoes[`${campo}:${i.id}`] ?? i[campo];

  const pessoas = useMemo(() => {
    if (!lista) return [];
    const base = ativas(lista);
    const filtrada =
      modo === 'ida'
        ? base.filter((i) => i.tipo_ida === TIPOS_IDA.van && (!horario || i.horario_van_ida === horario))
        : base.filter((i) => i.volta_van === 'Sim');
    return [...filtrada].sort((a, b) => ordenar(a, b, modo));
  }, [lista, modo, horario]);

  const ocupacao = useMemo(() => {
    const m = new Map<string, number>();
    for (const p of pessoas) {
      const v = valorVan(p).trim() || 'Sem van';
      m.set(v, (m.get(v) ?? 0) + 1);
    }
    return [...m.entries()].sort((a, b) => a[0].localeCompare(b[0], 'pt-BR', { numeric: true }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pessoas, edicoes, campo]);

  const alteradas = Object.keys(edicoes).length;

  async function salvar() {
    setSalvando(true);
    setMensagem(null);
    const alteracoes = Object.entries(edicoes).map(([chave, valor]) => {
      const [c, id] = chave.split(':');
      return { id, [c]: valor.trim() };
    });
    try {
      await chamar('PATCH', '/admin/inscricoes', { alteracoes }, true);
      setEdicoes({});
      await carregar();
      setMensagem({ tipo: 'sucesso', texto: 'Organização das vans salva.' });
    } catch (e) {
      setMensagem({ tipo: 'erro', texto: mensagemDe(e) });
    } finally {
      setSalvando(false);
    }
  }

  async function exportar() {
    if (!lista) return;
    const base = ativas(lista);
    const abas = horarios.map((h) => ({
      nome: `Ida sexta ${h.replace(':', 'h')}`,
      cabecalho: ['Van', 'Nome completo', 'WhatsApp', 'Município', 'Ponto de embarque', 'Situação'],
      linhas: base
        .filter((i) => i.tipo_ida === TIPOS_IDA.van && i.horario_van_ida === h)
        .sort((a, b) => ordenar(a, b, 'ida'))
        .map((i) => [i.van_ida || 'Sem van', i.nome, i.whatsapp, i.municipio_embarque, i.ponto_embarque, i.status]),
    }));
    abas.push({
      nome: 'Volta',
      cabecalho: ['Van', 'Nome completo', 'WhatsApp', 'Município de desembarque', '', 'Situação'],
      linhas: base
        .filter((i) => i.volta_van === 'Sim')
        .sort((a, b) => ordenar(a, b, 'volta'))
        .map((i) => [i.van_volta || 'Sem van', i.nome, i.whatsapp, i.municipio_desembarque, '', i.status]),
    });
    await baixarExcel(`vans-${ctx.evento?.nome ?? 'evento'}.xlsx`, abas);
  }

  if (erro && !lista) return <Aviso tipo="erro">{erro}</Aviso>;
  if (!lista) return <Carregando />;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-2">
        {(['ida', 'volta'] as Modo[]).map((m) => (
          <button key={m} type="button" onClick={() => setModo(m)}
            className={cx('min-h-11 rounded-xl px-5 font-bold', modo === m ? 'bg-primaria text-white' : 'border border-slate-200 bg-white text-slate-700')}>
            {m === 'ida' ? 'Ida (sexta)' : 'Volta'}
          </button>
        ))}
        <span className="mx-1 hidden w-px bg-slate-200 sm:block" />
        {modo === 'ida' &&
          horarios.map((h) => (
            <button key={h} type="button" onClick={() => setHorario(h)}
              className={cx('min-h-11 rounded-xl px-4 font-semibold', horario === h ? 'bg-secundaria text-white' : 'border border-slate-200 bg-white text-slate-700')}>
              {h}
            </button>
          ))}
      </div>

      <Aviso tipo="info">
        Escreva o número da van ao lado de cada pessoa (ex.: 1, 2, 3) e toque em “Salvar”. Cada van tem {lugares} lugares. Depois, baixe a lista em Excel para enviar.
      </Aviso>

      <div className="flex flex-wrap gap-2">
        {ocupacao.map(([van, n]) => (
          <span key={van} className={cx('rounded-xl px-3 py-1.5 text-sm font-bold',
            van === 'Sem van' ? 'bg-slate-200 text-slate-700' : n > lugares ? 'bg-red-100 text-red-800' : 'bg-emerald-100 text-emerald-900')}>
            {van === 'Sem van' ? `Sem van: ${n}` : `Van ${van}: ${n}/${lugares}`}{n > lugares && van !== 'Sem van' ? ' (lotada)' : ''}
          </span>
        ))}
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <p className="mr-auto font-semibold text-slate-700">{pessoas.length} {pessoas.length === 1 ? 'pessoa' : 'pessoas'}</p>
        <Botao variante="secundario" onClick={() => { setEdicoes({}); carregar(); }} carregando={carregando}>
          <RefreshCw className="size-4" aria-hidden /> Recarregar
        </Botao>
        {ctx.pode('exportar') && (
          <Botao variante="secundario" onClick={exportar}>
            <Download className="size-4" aria-hidden /> Baixar Excel das vans
          </Botao>
        )}
        {podeEditar && (
          <Botao onClick={salvar} carregando={salvando} disabled={!alteradas}>
            <Save className="size-4" aria-hidden /> Salvar {alteradas ? `(${alteradas})` : ''}
          </Botao>
        )}
      </div>
      {mensagem && <Aviso tipo={mensagem.tipo}>{mensagem.texto}</Aviso>}

      {pessoas.length === 0 ? (
        <Aviso tipo="info">Ninguém {modo === 'ida' ? 'pediu van neste horário' : 'vai voltar de van'} até agora.</Aviso>
      ) : (
        <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white">
          <table className="w-full min-w-[640px] text-left">
            <thead className="bg-slate-50 text-sm text-slate-600">
              <tr>
                <th className="w-28 px-3 py-3">Van</th>
                <th className="px-3 py-3">Nome completo</th>
                <th className="px-3 py-3">Município</th>
                {modo === 'ida' && <th className="px-3 py-3">Ponto de embarque</th>}
                <th className="px-3 py-3">WhatsApp</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {pessoas.map((p) => {
                const chave = `${campo}:${p.id}`;
                return (
                  <tr key={p.id} className={edicoes[chave] !== undefined ? 'bg-amber-50' : undefined}>
                    <td className="px-3 py-2">
                      {podeEditar ? (
                        <Entrada aria-label={`Van de ${p.nome}`} inputMode="numeric" className="!min-h-11 !py-1.5 !text-base" value={valorVan(p)}
                          onChange={(e) => setEdicoes((x) => ({ ...x, [chave]: e.target.value.slice(0, 20) }))} />
                      ) : (
                        valorVan(p) || '—'
                      )}
                    </td>
                    <td className="px-3 py-2 font-semibold">{p.nome}</td>
                    <td className="px-3 py-2">{modo === 'ida' ? p.municipio_embarque : p.municipio_desembarque}</td>
                    {modo === 'ida' && <td className="px-3 py-2 text-sm">{p.ponto_embarque}</td>}
                    <td className="px-3 py-2 text-sm whitespace-nowrap">{p.whatsapp}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
