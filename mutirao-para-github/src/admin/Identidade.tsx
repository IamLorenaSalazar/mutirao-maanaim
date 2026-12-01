import { useEffect, useState } from 'react';
import { Check, Copy, RotateCcw, Save } from 'lucide-react';
import { APARENCIA_PADRAO, type Aparencia } from '../../shared/tipos';
import {
  ELEMENTOS, FONTES, FUNDOS_CAPA, PALETA, PAPEIS_COR, PAPEIS_FONTE,
  type Elemento, type FundoCapa, type PapelCor, type PapelFonte,
} from '../../shared/identidade';
import { chamar, ErroApi, mensagemDe } from '../api';
import { aplicarTema, carregarFonte } from '../tema';
import { Aviso, Botao, Cartao, cx } from '../components/ui';
import { ElementoDecorativo } from '../components/ElementoDecorativo';
import { PreviaCelular } from './PreviaCelular';
import type { ContextoPainel } from './Painel';

const CAMPOS_IDENTIDADE = ['cor_primaria', 'cor_secundaria', 'cor_escura', 'cor_fundo', 'desfoque', 'fonte_titulos', 'fonte_texto', 'fonte_destaque', 'elemento_capa', 'fundo_capa', 'elemento_painel'] as const;

export default function Identidade({ ctx }: { ctx: ContextoPainel }) {
  const original = { ...APARENCIA_PADRAO, ...(ctx.publico?.aparencia ?? {}) };
  const [a, setA] = useState<Aparencia>(original);
  const [erros, setErros] = useState<Record<string, string>>({});
  const [msg, setMsg] = useState<{ tipo: 'sucesso' | 'erro'; texto: string } | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const [copiado, setCopiado] = useState('');

  // Mostra todas as fontes do catálogo para comparar.
  useEffect(() => Object.keys(FONTES).forEach(carregarFonte), []);
  // Prévia ao vivo no painel inteiro; ao sair sem salvar, volta ao tema salvo.
  useEffect(() => aplicarTema(a, ' • Organização'), [a]);
  useEffect(() => () => aplicarTema({ ...APARENCIA_PADRAO, ...(ctx.publico?.aparencia ?? {}) }, ' • Organização'), [ctx.publico]);

  const mudar = <K extends keyof Aparencia>(k: K, v: Aparencia[K]) => setA((x) => ({ ...x, [k]: v }));
  const alterado = CAMPOS_IDENTIDADE.some((k) => String(a[k]) !== String(original[k]));

  async function salvar() {
    setOcupado(true);
    setMsg(null);
    setErros({});
    try {
      await chamar('PUT', '/admin/aparencia', { aparencia: a });
      await ctx.aoMudarPublico();
      setMsg({ tipo: 'sucesso', texto: 'Identidade visual salva. Todos já veem a nova versão.' });
    } catch (e) {
      if (e instanceof ErroApi) setErros(e.campos);
      setMsg({ tipo: 'erro', texto: mensagemDe(e) });
    } finally {
      setOcupado(false);
    }
  }

  async function copiar(hex: string) {
    try {
      await navigator.clipboard.writeText(hex);
      setCopiado(hex);
      setTimeout(() => setCopiado(''), 1500);
    } catch {
      /* sem área de transferência */
    }
  }

  return (
    <div className="grid items-start gap-6 sm:grid-cols-[minmax(0,1fr)_260px] lg:grid-cols-[minmax(0,1fr)_300px] xl:grid-cols-[minmax(0,1fr)_340px]">
      <div className="min-w-0 space-y-5">
        <Aviso tipo="info">
          Os elementos do manual de mídias da ICM. Escolha quais usar e onde: a prévia ao lado e o próprio painel mudam na hora. Clique em <strong>Salvar</strong> para valer para todos.
        </Aviso>
        <Botao
          variante="secundario"
          onClick={() => setA((x) => ({ ...x, ...Object.fromEntries(CAMPOS_IDENTIDADE.map((k) => [k, APARENCIA_PADRAO[k]])) }))}
        >
          <RotateCcw className="size-4" aria-hidden /> Voltar ao padrão do manual
        </Botao>

        {/* ------------------------------------------------------------ cores */}
        <Cartao className="space-y-5">
          <div>
            <h2 className="text-xl font-bold">Paleta de cores</h2>
            <p className="text-sm text-slate-500">As seis cores oficiais. Toque numa cor para copiar o código.</p>
          </div>
          <div className="grid grid-cols-3 gap-2 lg:grid-cols-6">
            {PALETA.map((c) => (
              <button key={c.hex} type="button" onClick={() => copiar(c.hex)} className="group overflow-hidden rounded-xl border border-slate-200 bg-white text-left transition hover:shadow-md">
                <span className="block h-14" style={{ background: c.hex }} />
                <span className="block px-2 py-1.5">
                  <span className="block truncate text-xs font-semibold text-slate-800">{c.nome}</span>
                  <span className="flex items-center gap-1 font-mono text-[0.7rem] text-slate-500">
                    {copiado === c.hex ? <><Check className="size-3" aria-hidden /> copiado</> : <>{c.hex} <Copy className="size-3 opacity-0 transition group-hover:opacity-100" aria-hidden /></>}
                  </span>
                </span>
              </button>
            ))}
          </div>

          <div className="space-y-4">
            {(Object.entries(PAPEIS_COR) as [PapelCor, { nome: string; uso: string }][]).map(([k, papel]) => (
              <div key={k} className="space-y-2 rounded-2xl border border-slate-200/80 bg-papel/60 p-3">
                <div>
                  <p className="font-semibold text-slate-900">{papel.nome}</p>
                  <p className="text-xs text-slate-500">{papel.uso}</p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  {PALETA.map((c) => {
                    const ativo = a[k].toUpperCase() === c.hex;
                    return (
                      <button
                        key={c.hex}
                        type="button"
                        onClick={() => mudar(k, c.hex)}
                        aria-label={`${papel.nome}: ${c.nome}`}
                        aria-pressed={ativo}
                        className={cx('relative size-10 rounded-full border border-black/10 transition', ativo ? 'ring-2 ring-primaria ring-offset-2' : 'hover:scale-105')}
                        style={{ background: c.hex }}
                      >
                        {ativo && <Check className={cx('absolute inset-0 m-auto size-4', ['#F8F7F3', '#F5F5F5'].includes(c.hex) ? 'text-slate-800' : 'text-white')} aria-hidden />}
                      </button>
                    );
                  })}
                  <label className="flex items-center gap-1.5 rounded-full border border-dashed border-slate-300 py-1 pr-2.5 pl-1 text-xs font-semibold text-slate-600">
                    <input type="color" value={a[k]} onChange={(e) => mudar(k, e.target.value.toUpperCase())} className="size-8 cursor-pointer rounded-full border-0 bg-transparent p-0" aria-label={`${papel.nome}: outra cor`} />
                    Outra
                  </label>
                  <span className="font-mono text-xs text-slate-500">{a[k].toUpperCase()}</span>
                </div>
                {erros[k] && <p className="text-sm font-medium text-red-700">{erros[k]}</p>}
              </div>
            ))}
            <label className="block space-y-1.5 rounded-2xl border border-slate-200/80 bg-papel/60 p-3">
              <span className="block font-semibold text-slate-900">Efeito de vidro nos cartões: {a.desfoque}px</span>
              <span className="block text-xs text-slate-500">Desfoque por trás dos cartões da página de inscrição.</span>
              <input type="range" min={0} max={30} step={1} value={a.desfoque} onChange={(e) => mudar('desfoque', Number(e.target.value))} className="w-full accent-[var(--cor-primaria)]" />
            </label>
          </div>
        </Cartao>

        {/* ------------------------------------------------------------ fontes */}
        <Cartao className="space-y-5">
          <div>
            <h2 className="text-xl font-bold">Tipografia</h2>
            <p className="text-sm text-slate-500">
              Montserrat, Lora e League Gothic são do manual. Rather, Raph, Gotham e Kids Zone não são liberadas para sites: no lugar delas estão fontes gratuitas parecidas.
            </p>
          </div>
          <div className="grid gap-2 lg:grid-cols-2 2xl:grid-cols-3">
            {Object.values(FONTES).map((f) => (
              <div key={f.nome} className="rounded-xl border border-slate-200 bg-white p-3">
                <p className="truncate text-3xl leading-tight text-slate-900" style={{ fontFamily: f.pilha }}>Aa Mutirão</p>
                <p className="mt-1 font-semibold text-slate-800">{f.nome}</p>
                <p className="text-xs text-slate-500">{f.origem} • {f.tipo}</p>
              </div>
            ))}
          </div>

          <div className="space-y-4">
            {(Object.entries(PAPEIS_FONTE) as [PapelFonte, { nome: string; uso: string }][]).map(([k, papel]) => (
              <div key={k} className="space-y-2 rounded-2xl border border-slate-200/80 bg-papel/60 p-3">
                <div>
                  <p className="font-semibold text-slate-900">Fonte dos {papel.nome.toLowerCase()}</p>
                  <p className="text-xs text-slate-500">{papel.uso}{k === 'fonte_texto' ? '. Só fontes boas para leitura.' : ''}</p>
                </div>
                <div className="flex flex-wrap gap-2">
                  {Object.values(FONTES)
                    .filter((f) => k !== 'fonte_texto' || f.leitura)
                    .map((f) => {
                      const ativo = a[k] === f.nome;
                      return (
                        <button
                          key={f.nome}
                          type="button"
                          onClick={() => mudar(k, f.nome)}
                          aria-pressed={ativo}
                          className={cx('min-h-11 rounded-xl border-2 px-3 text-lg transition', ativo ? 'border-primaria bg-primaria/[0.08] text-primaria' : 'border-slate-200 bg-white text-slate-700 hover:border-slate-300')}
                          style={{ fontFamily: f.pilha }}
                        >
                          {f.nome}
                        </button>
                      );
                    })}
                </div>
                {erros[k] && <p className="text-sm font-medium text-red-700">{erros[k]}</p>}
              </div>
            ))}
          </div>
        </Cartao>

        {/* ------------------------------------------------------------ elementos */}
        <Cartao className="space-y-5">
          <div>
            <h2 className="text-xl font-bold">Elementos</h2>
            <p className="text-sm text-slate-500">Inspirados na igreja: os bancos, as colunas e a fachada de tijolos.</p>
          </div>

          <Escolha
            titulo="Faixa na capa da inscrição"
            valor={a.elemento_capa}
            aoMudar={(v) => mudar('elemento_capa', v as Elemento)}
            opcoes={Object.entries(ELEMENTOS).map(([k, e]) => ({ k, nome: e.nome, desc: e.descricao, amostra: <AmostraElemento tipo={k} /> }))}
          />
          <Escolha
            titulo="Fundo da capa da inscrição"
            valor={a.fundo_capa}
            aoMudar={(v) => mudar('fundo_capa', v as FundoCapa)}
            opcoes={Object.entries(FUNDOS_CAPA).map(([k, e]) => ({ k, nome: e.nome, desc: e.descricao, amostra: <AmostraFundo tipo={k} /> }))}
          />
          <Escolha
            titulo="Faixa no menu do painel"
            valor={a.elemento_painel}
            aoMudar={(v) => mudar('elemento_painel', v as Elemento)}
            opcoes={Object.entries(ELEMENTOS).map(([k, e]) => ({ k, nome: e.nome, desc: e.descricao, amostra: <AmostraElemento tipo={k} /> }))}
          />
          <p className="text-sm text-slate-500">O logotipo oficial é enviado na aba <strong>Aparência</strong>.</p>
        </Cartao>

        {msg && <Aviso tipo={msg.tipo}>{msg.texto}</Aviso>}
        {alterado && (
          <div className="sticky bottom-3 z-10 flex items-center gap-2 rounded-2xl border border-amber-200 bg-amber-50/95 p-2 pl-4 shadow-lg backdrop-blur">
            <span className="min-w-0 flex-1 truncate text-sm font-semibold text-amber-900">Mudanças não salvas</span>
            <Botao variante="secundario" onClick={() => setA(original)}>Desfazer</Botao>
            <Botao onClick={salvar} carregando={ocupado}>
              <Save className="size-4" aria-hidden /> Salvar
            </Botao>
          </div>
        )}
      </div>

      <div className="sm:sticky sm:top-24 sm:self-start">
        <p className="mb-2 font-semibold text-slate-600">Prévia no celular</p>
        <PreviaCelular aparencia={a} eventos={ctx.eventos} totalPassos={(ctx.publico?.campos ?? []).some((c) => c.ativo && c.local === 'extra') ? 8 : 7} />
      </div>
    </div>
  );
}

function Escolha({ titulo, valor, aoMudar, opcoes }: {
  titulo: string;
  valor: string;
  aoMudar: (v: string) => void;
  opcoes: { k: string; nome: string; desc: string; amostra: React.ReactNode }[];
}) {
  return (
    <div className="space-y-2">
      <p className="font-semibold text-slate-900">{titulo}</p>
      <div className="grid grid-cols-2 gap-2 xl:grid-cols-4">
        {opcoes.map((o) => {
          const ativo = valor === o.k;
          return (
            <button
              key={o.k}
              type="button"
              onClick={() => aoMudar(o.k)}
              aria-pressed={ativo}
              className={cx('space-y-2 rounded-xl border-2 p-2.5 text-left transition', ativo ? 'border-primaria bg-primaria/[0.06]' : 'border-slate-200 bg-white hover:border-slate-300')}
            >
              <span className="block">{o.amostra}</span>
              <span className="flex items-center gap-1 text-sm font-semibold text-slate-900">{ativo && <Check className="size-4 text-primaria" aria-hidden />}{o.nome}</span>
              <span className="block text-[0.7rem] leading-snug text-slate-500">{o.desc}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}

function AmostraElemento({ tipo }: { tipo: string }) {
  return (
    <span className="flex h-10 items-center rounded-lg bg-gradient-to-br from-primaria to-escura px-2">
      {tipo === 'nenhum' ? <span className="w-full text-center text-[0.7rem] text-white/60">—</span> : <ElementoDecorativo tipo={tipo} className="w-full" />}
    </span>
  );
}

function AmostraFundo({ tipo }: { tipo: string }) {
  const classe = tipo === 'tijolos' ? 'fundo-tijolos' : tipo === 'liso' ? 'bg-primaria' : 'bg-gradient-to-br from-primaria via-primaria to-escura';
  return <span className={cx('block h-10 rounded-lg', classe)} />;
}
