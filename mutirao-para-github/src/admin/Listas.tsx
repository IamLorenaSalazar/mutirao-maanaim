import { useEffect, useMemo, useState } from 'react';
import { Plus, Save, Trash2 } from 'lucide-react';
import { TIPOS_LISTA, type PontoEmbarque, type TipoLista } from '../../shared/tipos';
import { chamar, mensagemDe } from '../api';
import { AreaTexto, Aviso, Botao, Campo, Carregando, Cartao, cx, Entrada } from '../components/ui';
import type { ContextoPainel } from './Painel';

type Dados = { listas: Record<TipoLista, string[]>; pontos: PontoEmbarque[] };

export default function Listas({ ctx }: { ctx: ContextoPainel }) {
  const [dados, setDados] = useState<Dados | null>(null);
  const [erro, setErro] = useState('');
  const [aba, setAba] = useState<TipoLista | 'pontos'>('pontos');

  const carregar = async () => {
    try {
      setDados(await chamar<Dados>('GET', '/admin/listas'));
      setErro('');
    } catch (e) {
      setErro(mensagemDe(e));
    }
  };
  useEffect(() => {
    carregar();
  }, []);

  if (erro && !dados) return <Aviso tipo="erro">{erro}</Aviso>;
  if (!dados) return <Carregando />;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-2">
        {([['pontos', 'Pontos de embarque'], ...Object.entries(TIPOS_LISTA)] as [string, string][]).map(([id, rotulo]) => (
          <button key={id} type="button" onClick={() => setAba(id as any)}
            className={cx('min-h-11 rounded-xl px-4 font-semibold', aba === id ? 'bg-primaria text-white' : 'border border-slate-200 bg-white text-slate-700')}>
            {rotulo}
          </button>
        ))}
      </div>
      {aba === 'pontos' ? (
        <EditorPontos inicial={dados.pontos} aoSalvar={async () => { await carregar(); await ctx.aoMudarPublico(); }} />
      ) : (
        <EditorLista key={aba} tipo={aba} inicial={dados.listas[aba]} aoSalvar={async () => { await carregar(); await ctx.aoMudarPublico(); }} />
      )}
    </div>
  );
}

function EditorLista({ tipo, inicial, aoSalvar }: { tipo: TipoLista; inicial: string[]; aoSalvar: () => Promise<void> }) {
  const [texto, setTexto] = useState(inicial.join('\n'));
  const [ocupado, setOcupado] = useState(false);
  const [msg, setMsg] = useState<{ tipo: 'sucesso' | 'erro'; texto: string } | null>(null);
  const itens = texto.split('\n').map((l) => l.trim()).filter(Boolean);

  async function salvar() {
    setOcupado(true);
    setMsg(null);
    try {
      await chamar('PUT', '/admin/listas', { tipo, itens });
      await aoSalvar();
      setMsg({ tipo: 'sucesso', texto: 'Lista salva. Já aparece na inscrição.' });
    } catch (e) {
      setMsg({ tipo: 'erro', texto: mensagemDe(e) });
    } finally {
      setOcupado(false);
    }
  }

  return (
    <Cartao className="max-w-2xl space-y-4">
      <h2 className="text-xl font-bold">{TIPOS_LISTA[tipo]}</h2>
      <Campo rotulo="Um item por linha, na ordem em que devem aparecer" id="lt" ajuda={`${itens.length} itens.${tipo === 'habilidade' ? ' A opção “Outras” é adicionada sozinha.' : ''}`}>
        <AreaTexto id="lt" className="min-h-80 font-mono" value={texto} onChange={(e) => setTexto(e.target.value)} />
      </Campo>
      <Aviso tipo="info">Renomear ou tirar um item não muda as inscrições que já foram feitas.</Aviso>
      {msg && <Aviso tipo={msg.tipo}>{msg.texto}</Aviso>}
      <Botao grande onClick={salvar} carregando={ocupado}><Save className="size-5" aria-hidden /> Salvar lista</Botao>
    </Cartao>
  );
}

function EditorPontos({ inicial, aoSalvar }: { inicial: PontoEmbarque[]; aoSalvar: () => Promise<void> }) {
  const [pontos, setPontos] = useState(inicial);
  const [ocupado, setOcupado] = useState(false);
  const [msg, setMsg] = useState<{ tipo: 'sucesso' | 'erro'; texto: string } | null>(null);
  const [novoMunicipio, setNovoMunicipio] = useState('');
  const municipios = useMemo(() => [...new Set(pontos.map((p) => p.municipio))].filter(Boolean).sort((a, b) => a.localeCompare(b, 'pt-BR')), [pontos]);

  const alterar = (idx: number, p: Partial<PontoEmbarque>) => setPontos((l) => l.map((x, i) => (i === idx ? { ...x, ...p } : x)));

  async function salvar() {
    setOcupado(true);
    setMsg(null);
    try {
      await chamar('PUT', '/admin/pontos', { pontos: pontos.filter((p) => p.municipio.trim() && p.nome.trim()) });
      await aoSalvar();
      setMsg({ tipo: 'sucesso', texto: 'Pontos salvos. Já aparecem na inscrição.' });
    } catch (e) {
      setMsg({ tipo: 'erro', texto: mensagemDe(e) });
    } finally {
      setOcupado(false);
    }
  }

  return (
    <div className="space-y-4">
      <Aviso tipo="info">Os municípios com pontos ativos aparecem como opção de embarque (ida) e de desembarque (volta). Desmarque “Ativo” para esconder um ponto sem apagá-lo.</Aviso>
      {municipios.map((m) => (
        <Cartao key={m} className="space-y-3 !p-4">
          <h3 className="text-lg font-bold text-primaria">{m}</h3>
          {pontos.map((p, idx) =>
            p.municipio !== m ? null : (
              <div key={idx} className="flex flex-wrap items-center gap-2">
                <Entrada aria-label="Nome do ponto" className="!min-h-11 flex-1 !py-2 !text-base" value={p.nome} onChange={(e) => alterar(idx, { nome: e.target.value })} />
                <label className="flex min-h-11 items-center gap-2 rounded-xl border border-slate-200 bg-white px-3">
                  <input type="checkbox" className="size-5 accent-[var(--cor-primaria)]" checked={p.ativo} onChange={(e) => alterar(idx, { ativo: e.target.checked })} /> Ativo
                </label>
                <Botao variante="perigo" aria-label="Apagar ponto" onClick={() => setPontos((l) => l.filter((_, i) => i !== idx))}><Trash2 className="size-4" aria-hidden /></Botao>
              </div>
            ),
          )}
          <Botao variante="secundario" onClick={() => setPontos((l) => [...l, { municipio: m, nome: '', ativo: true }])}>
            <Plus className="size-4" aria-hidden /> Adicionar ponto em {m}
          </Botao>
        </Cartao>
      ))}
      <Cartao className="space-y-3 !p-4">
        <h3 className="font-bold">Novo município</h3>
        <div className="flex flex-wrap gap-2">
          <Entrada aria-label="Nome do município" className="!min-h-11 flex-1 !py-2 !text-base uppercase" value={novoMunicipio} placeholder="Ex.: GUARAPARI"
            onChange={(e) => setNovoMunicipio(e.target.value.toUpperCase())} />
          <Botao variante="secundario" disabled={!novoMunicipio.trim()}
            onClick={() => { setPontos((l) => [...l, { municipio: novoMunicipio.trim(), nome: '', ativo: true }]); setNovoMunicipio(''); }}>
            <Plus className="size-4" aria-hidden /> Adicionar
          </Botao>
        </div>
      </Cartao>
      {msg && <Aviso tipo={msg.tipo}>{msg.texto}</Aviso>}
      <div className="sticky bottom-3">
        <Botao grande onClick={salvar} carregando={ocupado}><Save className="size-5" aria-hidden /> Salvar pontos de embarque</Botao>
      </div>
    </div>
  );
}
