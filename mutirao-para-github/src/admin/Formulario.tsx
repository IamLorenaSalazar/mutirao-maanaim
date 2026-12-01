import { useEffect, useState } from 'react';
import { ArrowDown, ArrowUp, Eye, Plus, Save, Trash2 } from 'lucide-react';
import { LOCAIS_CAMPO, TIPOS_CAMPO, tipoComOpcoes, type CampoExtra, type LocalCampo, type TipoCampo, type ValorExtra } from '../../shared/campos';
import { chamar, ErroApi, mensagemDe } from '../api';
import { AreaTexto, Aviso, Botao, Campo, Carregando, Cartao, cx, Entrada, Selecao } from '../components/ui';
import { CampoExtraEntrada } from '../components/CampoExtraEntrada';
import type { ContextoPainel } from './Painel';

type Rascunho = Omit<CampoExtra, 'opcoes'> & { opcoesTexto: string };

const novo = (): Rascunho => ({
  id: '',
  chave: '',
  evento_id: '',
  local: 'extra',
  rotulo: '',
  ajuda: '',
  tipo: 'escolha',
  opcoesTexto: '',
  obrigatorio: true,
  ativo: true,
  ordem: 0,
});

const paraCampo = (r: Rascunho): CampoExtra => ({
  ...r,
  opcoes: r.opcoesTexto.split('\n').map((o) => o.trim()).filter(Boolean),
});

export default function Formulario({ ctx }: { ctx: ContextoPainel }) {
  const [campos, setCampos] = useState<Rascunho[] | null>(null);
  const [erro, setErro] = useState('');
  const [erros, setErros] = useState<Record<string, string>>({});
  const [msg, setMsg] = useState<{ tipo: 'sucesso' | 'erro'; texto: string } | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const [alterado, setAlterado] = useState(false);

  const carregar = async () => {
    try {
      const lista = await chamar<CampoExtra[]>('GET', '/admin/campos');
      setCampos(lista.map(({ opcoes, ...c }) => ({ ...c, opcoesTexto: opcoes.join('\n') })));
      setAlterado(false);
      setErro('');
    } catch (e) {
      setErro(mensagemDe(e));
    }
  };
  useEffect(() => {
    carregar();
  }, []);

  const mudar = (idx: number, p: Partial<Rascunho>) => {
    setCampos((l) => l?.map((c, i) => (i === idx ? { ...c, ...p } : c)) ?? l);
    setAlterado(true);
  };
  const mover = (idx: number, d: -1 | 1) => {
    setCampos((l) => {
      if (!l) return l;
      const n = [...l];
      const [x] = n.splice(idx, 1);
      n.splice(idx + d, 0, x);
      return n;
    });
    setAlterado(true);
  };

  async function salvar() {
    if (!campos) return;
    setOcupado(true);
    setMsg(null);
    setErros({});
    try {
      await chamar('PUT', '/admin/campos', { campos: campos.map(paraCampo) });
      await carregar();
      await ctx.aoMudarPublico();
      setMsg({ tipo: 'sucesso', texto: 'Perguntas salvas. Já aparecem na inscrição e viraram colunas na planilha.' });
    } catch (e) {
      if (e instanceof ErroApi) setErros(e.campos);
      setMsg({ tipo: 'erro', texto: mensagemDe(e) });
    } finally {
      setOcupado(false);
    }
  }

  if (erro && !campos) return <Aviso tipo="erro">{erro}</Aviso>;
  if (!campos) return <Carregando />;

  return (
    <div className="space-y-4">
      <Aviso tipo="info" titulo="Perguntas extras da inscrição">
        Crie perguntas além das fixas (por exemplo, tamanho de camiseta ou restrição alimentar). Cada pergunta vira uma coluna
        na aba Inscricoes da planilha, começando com “x_”. Apagar uma pergunta só tira ela do formulário: as respostas já dadas continuam na planilha.
      </Aviso>

      {campos.length === 0 && <p className="text-slate-600">Nenhuma pergunta extra ainda.</p>}

      {campos.map((c, idx) => (
        <EditorPergunta
          key={c.id || `novo-${idx}`}
          c={c}
          idx={idx}
          total={campos.length}
          erros={erros}
          eventos={ctx.eventos.map((e) => ({ id: e.id, nome: `${e.nome} • ${e.data.split('-').reverse().join('/')}` }))}
          aoMudar={(p) => mudar(idx, p)}
          aoMover={(d) => mover(idx, d)}
          aoApagar={() => {
            setCampos((l) => l?.filter((_, i) => i !== idx) ?? l);
            setAlterado(true);
          }}
        />
      ))}

      {msg && <Aviso tipo={msg.tipo}>{msg.texto}</Aviso>}
      <div className="sticky bottom-3 flex flex-wrap gap-3 rounded-2xl bg-fundo/90 py-2 backdrop-blur">
        <Botao variante="secundario" onClick={() => { setCampos((l) => [...(l ?? []), novo()]); setAlterado(true); }}>
          <Plus className="size-4" aria-hidden /> Nova pergunta
        </Botao>
        <Botao onClick={salvar} carregando={ocupado} disabled={!alterado}>
          <Save className="size-4" aria-hidden /> Salvar perguntas
        </Botao>
        {alterado && <span className="self-center text-sm font-medium text-amber-700">Há mudanças não salvas</span>}
      </div>
    </div>
  );
}

function EditorPergunta({
  c, idx, total, erros, eventos, aoMudar, aoMover, aoApagar,
}: {
  c: Rascunho;
  idx: number;
  total: number;
  erros: Record<string, string>;
  eventos: { id: string; nome: string }[];
  aoMudar: (p: Partial<Rascunho>) => void;
  aoMover: (d: -1 | 1) => void;
  aoApagar: () => void;
}) {
  const [previa, setPrevia] = useState<ValorExtra>(c.tipo === 'multipla' ? [] : '');
  const [confirmarApagar, setConfirmarApagar] = useState(false);
  const campo = paraCampo(c);
  const id = (s: string) => `p${idx}-${s}`;

  return (
    <Cartao className={cx('space-y-4 !p-4 sm:!p-5', !c.ativo && 'opacity-70')}>
      <div className="flex flex-wrap items-center gap-2">
        <span className="rounded-lg bg-primaria/10 px-2.5 py-1 text-sm font-bold text-primaria">Pergunta {idx + 1}</span>
        {c.chave && <span className="font-mono text-xs text-slate-500">coluna {c.chave}</span>}
        {!c.ativo && <span className="rounded-lg bg-slate-200 px-2 py-0.5 text-xs font-bold text-slate-700">escondida</span>}
        <span className="flex-1" />
        <Botao variante="fantasma" aria-label="Subir" disabled={idx === 0} onClick={() => aoMover(-1)}><ArrowUp className="size-4" aria-hidden /></Botao>
        <Botao variante="fantasma" aria-label="Descer" disabled={idx === total - 1} onClick={() => aoMover(1)}><ArrowDown className="size-4" aria-hidden /></Botao>
        <Botao variante="perigo" aria-label="Apagar pergunta" onClick={() => setConfirmarApagar(true)}><Trash2 className="size-4" aria-hidden /></Botao>
      </div>

      {confirmarApagar && (
        <div className="flex flex-wrap items-center gap-2 rounded-xl border border-red-200 bg-red-50 p-3">
          <p className="flex-1 font-medium text-red-900">Tirar esta pergunta do formulário? As respostas já dadas continuam na planilha.</p>
          <Botao variante="perigo" onClick={aoApagar}>Sim, tirar</Botao>
          <Botao variante="secundario" onClick={() => setConfirmarApagar(false)}>Não</Botao>
        </div>
      )}

      <div className="grid gap-4 lg:grid-cols-2">
        <div className="space-y-4">
          <Campo rotulo="Pergunta" erro={erros[`${idx}.rotulo`]} id={id('r')}>
            <Entrada id={id('r')} value={c.rotulo} placeholder="Ex.: Qual o tamanho da sua camiseta?" onChange={(e) => aoMudar({ rotulo: e.target.value })} />
          </Campo>
          <Campo rotulo="Explicação (opcional)" id={id('a')}>
            <Entrada id={id('a')} value={c.ajuda} placeholder="Aparece em letras menores, abaixo da pergunta" onChange={(e) => aoMudar({ ajuda: e.target.value })} />
          </Campo>
          <div className="grid gap-4 sm:grid-cols-2">
            <Campo rotulo="Tipo de resposta" id={id('t')}>
              <Selecao id={id('t')} value={c.tipo} onChange={(e) => { aoMudar({ tipo: e.target.value as TipoCampo }); setPrevia(e.target.value === 'multipla' ? [] : ''); }}>
                {Object.entries(TIPOS_CAMPO).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
              </Selecao>
            </Campo>
            <Campo rotulo="Onde aparece" id={id('l')}>
              <Selecao id={id('l')} value={c.local} onChange={(e) => aoMudar({ local: e.target.value as LocalCampo })}>
                {Object.entries(LOCAIS_CAMPO).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
              </Selecao>
            </Campo>
          </div>
          {tipoComOpcoes(c.tipo) && (
            <Campo rotulo="Opções (uma por linha)" erro={erros[`${idx}.opcoes`]} id={id('o')}>
              <AreaTexto id={id('o')} value={c.opcoesTexto} placeholder={'P\nM\nG\nGG'} onChange={(e) => aoMudar({ opcoesTexto: e.target.value })} />
            </Campo>
          )}
          <Campo rotulo="Vale para" id={id('e')}>
            <Selecao id={id('e')} value={c.evento_id} onChange={(e) => aoMudar({ evento_id: e.target.value })}>
              <option value="">Todos os eventos</option>
              {eventos.map((e) => <option key={e.id} value={e.id}>Só {e.nome}</option>)}
            </Selecao>
          </Campo>
          <div className="flex flex-wrap gap-3">
            <label className="flex min-h-11 cursor-pointer items-center gap-2 rounded-xl border border-slate-200 bg-white px-3">
              <input type="checkbox" className="size-5 accent-[var(--cor-primaria)]" checked={c.obrigatorio} onChange={(e) => aoMudar({ obrigatorio: e.target.checked })} />
              Resposta obrigatória
            </label>
            <label className="flex min-h-11 cursor-pointer items-center gap-2 rounded-xl border border-slate-200 bg-white px-3">
              <input type="checkbox" className="size-5 accent-[var(--cor-primaria)]" checked={c.ativo} onChange={(e) => aoMudar({ ativo: e.target.checked })} />
              Mostrar no formulário
            </label>
          </div>
        </div>

        <div className="rounded-2xl border border-dashed border-slate-300 bg-fundo/60 p-4">
          <p className="mb-3 flex items-center gap-1.5 text-sm font-semibold text-slate-500"><Eye className="size-4" aria-hidden /> Como o voluntário vê</p>
          {c.rotulo.trim() ? (
            <CampoExtraEntrada campo={{ ...campo, chave: `previa-${idx}` }} valor={previa} aoMudar={setPrevia} />
          ) : (
            <p className="text-slate-500">Escreva a pergunta para ver a prévia.</p>
          )}
        </div>
      </div>
    </Cartao>
  );
}
