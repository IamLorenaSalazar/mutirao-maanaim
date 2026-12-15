import { useEffect, useState } from 'react';
import { ArrowDown, ArrowUp, EyeOff, Plus, RotateCcw, Trash2 } from 'lucide-react';
import { APARENCIA_PADRAO, type Aparencia } from '../../shared/tipos';
import { ICONES_REQUISITO, juntarPassos, juntarRequisitos, lerPassos, lerRequisitos, type IconeRequisito, type Requisito } from '../../shared/inicio';
import { AreaTexto, Botao, Campo, cx, Entrada, Selecao } from '../components/ui';
import { IconeRequisitoSvg } from '../components/IconeRequisito';

type Mudar = <K extends keyof Aparencia>(k: K, v: Aparencia[K]) => void;

const mover = <T,>(lista: T[], i: number, d: -1 | 1) => {
  const n = [...lista];
  const [x] = n.splice(i, 1);
  n.splice(i + d, 0, x);
  return n;
};

/** Editor de tudo que aparece na tela inicial da inscrição. */
export function EditorTelaInicial({ a, mudar, erros }: { a: Aparencia; mudar: Mudar; erros: Record<string, string> }) {
  // Listas guardadas aqui enquanto você digita (um item com texto apagado não some na hora).
  const [requisitos, setReqLocal] = useState(() => lerRequisitos(a.inicio_requisitos));
  const [passos, setPassosLocal] = useState(() => lerPassos(a.inicio_passos));
  useEffect(() => {
    if (juntarRequisitos(requisitos) !== a.inicio_requisitos) setReqLocal(lerRequisitos(a.inicio_requisitos));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [a.inicio_requisitos]);
  useEffect(() => {
    if (juntarPassos(passos) !== a.inicio_passos) setPassosLocal(lerPassos(a.inicio_passos));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [a.inicio_passos]);
  const setRequisitos = (l: Requisito[]) => {
    setReqLocal(l);
    mudar('inicio_requisitos', juntarRequisitos(l));
  };
  const setPassos = (l: string[]) => {
    setPassosLocal(l);
    mudar('inicio_passos', juntarPassos(l));
  };

  return (
    <div className="space-y-6">
      <p className="text-sm text-slate-600">
        Tudo o que aparece na primeira tela do link de inscrição. Deixe um campo vazio, ou exclua todos os itens de uma lista, para ele sumir da tela.
        O nome, a data, o local e o aviso do evento são editados na aba <strong>Eventos</strong>.
      </p>
      <Botao
        variante="secundario"
        onClick={() =>
          (Object.keys(APARENCIA_PADRAO) as (keyof Aparencia)[])
            .filter((k) => k.startsWith('inicio_'))
            .forEach((k) => mudar(k, APARENCIA_PADRAO[k]))
        }
      >
        <RotateCcw className="size-4" aria-hidden /> Voltar aos textos padrão da tela inicial
      </Botao>

      <Bloco titulo="Capa">
        <Campo rotulo="Selo acima do nome do evento" id="ti-selo" ajuda="{regiao} vira a região do evento. Vazio = sem selo.">
          <Entrada id="ti-selo" value={a.inicio_selo} placeholder="Link oficial • voluntários {regiao}" onChange={(e) => mudar('inicio_selo', e.target.value)} />
        </Campo>
        <p className="text-sm text-slate-500">O elemento decorativo e o fundo da capa são escolhidos em <strong>Identidade visual</strong>.</p>
      </Bloco>

      <Bloco titulo="Lista com ícones">
        <Campo rotulo="Título da lista" id="ti-req-titulo">
          <Entrada id="ti-req-titulo" value={a.inicio_requisitos_titulo} placeholder="Quem pode participar" onChange={(e) => mudar('inicio_requisitos_titulo', e.target.value)} />
        </Campo>
        <div className="space-y-2">
          {requisitos.map((r, i) => (
            <div key={i} className="flex flex-wrap items-center gap-x-1.5 gap-y-2 rounded-xl border border-slate-200 bg-white p-2">
              <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-primaria/10 text-primaria">
                <IconeRequisitoSvg icone={r.icone} className="size-4" />
              </span>
              <Selecao
                aria-label="Ícone"
                className="!min-h-10 !w-32 min-w-0 !px-2 !py-1.5 !text-sm"
                value={r.icone}
                onChange={(e) => setRequisitos(requisitos.map((x, j) => (j === i ? { ...x, icone: e.target.value as IconeRequisito } : x)))}
              >
                {Object.entries(ICONES_REQUISITO).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
              </Selecao>
              <Entrada
                aria-label="Texto do item"
                className="order-last !min-h-10 basis-full !py-1.5 !text-base"
                value={r.texto}
                onChange={(e) => setRequisitos(requisitos.map((x, j) => (j === i ? { ...x, texto: e.target.value } : x)))}
              />
              <span className="flex-1" />
              <Ordem i={i} total={requisitos.length} aoMover={(d) => setRequisitos(mover(requisitos, i, d))} aoExcluir={() => setRequisitos(requisitos.filter((_, j) => j !== i))} />
            </div>
          ))}
          {requisitos.length < 12 && (
            <Botao variante="secundario" onClick={() => setRequisitos([...requisitos, { icone: 'check', texto: 'Novo item' }])}>
              <Plus className="size-4" aria-hidden /> Adicionar item
            </Botao>
          )}
          {!requisitos.length && <Escondido />}
        </div>
      </Bloco>

      <Bloco titulo="Lista numerada">
        <Campo rotulo="Título da lista" id="ti-passos-titulo">
          <Entrada id="ti-passos-titulo" value={a.inicio_passos_titulo} placeholder="Como funciona" onChange={(e) => mudar('inicio_passos_titulo', e.target.value)} />
        </Campo>
        <div className="space-y-2">
          {passos.map((p, i) => (
            <div key={i} className="flex items-center gap-2 rounded-xl border border-slate-200 bg-white p-2">
              <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-secundaria text-sm font-bold text-white">{i + 1}</span>
              <Entrada
                aria-label={`Passo ${i + 1}`}
                className="!min-h-10 min-w-0 flex-1 !py-1.5 !text-base"
                value={p}
                onChange={(e) => setPassos(passos.map((x, j) => (j === i ? e.target.value : x)))}
              />
              <Ordem i={i} total={passos.length} aoMover={(d) => setPassos(mover(passos, i, d))} aoExcluir={() => setPassos(passos.filter((_, j) => j !== i))} />
            </div>
          ))}
          {passos.length < 12 && (
            <Botao variante="secundario" onClick={() => setPassos([...passos, 'Novo passo'])}>
              <Plus className="size-4" aria-hidden /> Adicionar passo
            </Botao>
          )}
          {!passos.length && <Escondido />}
        </div>
      </Bloco>

      <Bloco titulo="Botão">
        <div className="grid gap-4 xl:grid-cols-2">
          <Campo rotulo="Com inscrições abertas" erro={erros.inicio_botao} id="ti-botao">
            <Entrada id="ti-botao" value={a.inicio_botao} onChange={(e) => mudar('inicio_botao', e.target.value)} />
          </Campo>
          <Campo rotulo="Com inscrições encerradas" erro={erros.inicio_botao_fechado} id="ti-botao-f">
            <Entrada id="ti-botao-f" value={a.inicio_botao_fechado} onChange={(e) => mudar('inicio_botao_fechado', e.target.value)} />
          </Campo>
        </div>
      </Bloco>

      <Bloco titulo="Mensagens">
        <Campo rotulo="Sem evento aberto: título" id="ti-sem-t">
          <Entrada id="ti-sem-t" value={a.inicio_sem_evento_titulo} onChange={(e) => mudar('inicio_sem_evento_titulo', e.target.value)} />
        </Campo>
        <Campo rotulo="Sem evento aberto: texto" id="ti-sem-x">
          <AreaTexto id="ti-sem-x" className="!min-h-20" value={a.inicio_sem_evento_texto} onChange={(e) => mudar('inicio_sem_evento_texto', e.target.value)} />
        </Campo>
        <Campo rotulo="Inscrições encerradas: título" id="ti-fec-t">
          <Entrada id="ti-fec-t" value={a.inicio_fechado_titulo} onChange={(e) => mudar('inicio_fechado_titulo', e.target.value)} />
        </Campo>
        <Campo rotulo="Inscrições encerradas: texto" id="ti-fec-x">
          <AreaTexto id="ti-fec-x" className="!min-h-20" value={a.inicio_fechado_texto} onChange={(e) => mudar('inicio_fechado_texto', e.target.value)} />
        </Campo>
      </Bloco>
    </div>
  );
}

function Bloco({ titulo, children }: { titulo: string; children: React.ReactNode }) {
  return (
    <section className="space-y-4 rounded-2xl border border-slate-200/80 bg-papel/60 p-4">
      <h3 className="text-sm font-bold tracking-wider text-slate-500 uppercase">{titulo}</h3>
      {children}
    </section>
  );
}

function Ordem({ i, total, aoMover, aoExcluir }: { i: number; total: number; aoMover: (d: -1 | 1) => void; aoExcluir: () => void }) {
  const base = 'flex size-10 items-center justify-center rounded-lg text-slate-500 transition hover:bg-slate-100 disabled:opacity-30';
  return (
    <div className="flex shrink-0 items-center">
      <button type="button" className={base} disabled={i === 0} onClick={() => aoMover(-1)} aria-label="Subir"><ArrowUp className="size-4" aria-hidden /></button>
      <button type="button" className={base} disabled={i === total - 1} onClick={() => aoMover(1)} aria-label="Descer"><ArrowDown className="size-4" aria-hidden /></button>
      <button type="button" className={cx(base, 'text-red-600 hover:bg-red-50')} onClick={aoExcluir} aria-label="Excluir"><Trash2 className="size-4" aria-hidden /></button>
    </div>
  );
}

function Escondido() {
  return (
    <p className="flex items-center gap-1.5 text-sm text-slate-500">
      <EyeOff className="size-4" aria-hidden /> Lista vazia: ela não aparece na tela inicial.
    </p>
  );
}
