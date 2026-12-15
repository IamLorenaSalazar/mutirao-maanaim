import { useState } from 'react';
import { Pencil, Plus, Trash2, X } from 'lucide-react';
import { CHEGADAS, DEMAIS_VAZIO, type Evento } from '../../shared/tipos';
import { dataISOparaBR } from '../../shared/validacao';
import { chamar, ErroApi, mensagemDe } from '../api';
import { AreaTexto, Aviso, Botao, Campo, Cartao, Entrada, Escolha, Selecao } from '../components/ui';
import type { ContextoPainel } from './Painel';

const NOVO: Evento = {
  id: '',
  nome: 'Mutirão Maanaim',
  data: '',
  local: 'Maanaim de Marechal Floriano',
  regiao: 'Grande Vitória',
  situacao: 'Aberto',
  horarios_van: [
    { hora: '07:00', chegada: CHEGADAS.sextaManha },
    { hora: '19:00', chegada: CHEGADAS.sextaNoite },
  ],
  lugares_van: 14,
  aviso_inscricao:
    'As confirmações serão feitas após a data limite de inscrição. A confirmação será enviada no grupo de WhatsApp, com a listagem oficial.',
  aviso_volta: '',
  link_grupo: '',
  demais_localidades: DEMAIS_VAZIO,
  criado_em: '',
};

export default function Eventos({ ctx }: { ctx: ContextoPainel }) {
  const [editando, setEditando] = useState<Evento | null>(null);
  const [erros, setErros] = useState<Record<string, string>>({});
  const [mensagem, setMensagem] = useState<{ tipo: 'sucesso' | 'erro'; texto: string } | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const [apagando, setApagando] = useState<Evento | null>(null);
  const regioes = ctx.publico?.listas.regiao ?? ['Grande Vitória'];

  const mudar = <K extends keyof Evento>(k: K, v: Evento[K]) => setEditando((e) => (e ? { ...e, [k]: v } : e));

  async function salvar() {
    if (!editando) return;
    setOcupado(true);
    setErros({});
    setMensagem(null);
    try {
      await chamar('POST', '/admin/eventos', { evento: editando });
      await ctx.recarregarEventos();
      await ctx.aoMudarPublico();
      setEditando(null);
      setMensagem({ tipo: 'sucesso', texto: 'Evento salvo.' });
    } catch (e) {
      if (e instanceof ErroApi) setErros(e.campos);
      setMensagem({ tipo: 'erro', texto: mensagemDe(e) });
    } finally {
      setOcupado(false);
    }
  }

  async function apagarDados() {
    if (!apagando) return;
    setOcupado(true);
    setMensagem(null);
    try {
      const r = await chamar<{ apagadas: number }>('POST', '/admin/eventos/apagar-dados', { id: apagando.id });
      setMensagem({ tipo: 'sucesso', texto: `Dados pessoais apagados de ${r.apagadas} inscrições. Os números dos relatórios continuam.` });
      setApagando(null);
    } catch (e) {
      setMensagem({ tipo: 'erro', texto: mensagemDe(e) });
    } finally {
      setOcupado(false);
    }
  }

  if (editando) {
    return (
      <Cartao className="max-w-3xl space-y-5">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-xl font-bold">{editando.id ? 'Editar evento' : 'Novo evento'}</h2>
          <Botao variante="fantasma" onClick={() => setEditando(null)} aria-label="Fechar"><X className="size-5" aria-hidden /></Botao>
        </div>
        <div className="grid gap-5 sm:grid-cols-2">
          <Campo rotulo="Nome do evento" erro={erros.nome} id="en"><Entrada id="en" value={editando.nome} onChange={(e) => mudar('nome', e.target.value)} /></Campo>
          <Campo rotulo="Data (dia principal)" erro={erros.data} id="ed"><Entrada id="ed" type="date" value={editando.data} onChange={(e) => mudar('data', e.target.value)} /></Campo>
          <Campo rotulo="Local" id="el"><Entrada id="el" value={editando.local} onChange={(e) => mudar('local', e.target.value)} /></Campo>
          <Campo rotulo="Região" id="er">
            <Selecao id="er" value={editando.regiao} onChange={(e) => mudar('regiao', e.target.value)}>
              {[...new Set([...regioes, editando.regiao].filter(Boolean))].map((r) => <option key={r}>{r}</option>)}
            </Selecao>
          </Campo>
        </div>
        <Campo rotulo="Inscrições">
          <Escolha colunas={2} valor={editando.situacao} aoMudar={(v) => mudar('situacao', v)}
            opcoes={[{ valor: 'Aberto', rotulo: 'Abertas', detalhe: 'Pessoas podem se inscrever e alterar' }, { valor: 'Fechado', rotulo: 'Encerradas', detalhe: 'Só é possível consultar' }]} />
        </Campo>

        <div className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4">
          <p className="font-semibold">Horários da van na sexta-feira</p>
          {editando.horarios_van.map((h, idx) => (
            <div key={idx} className="flex flex-wrap items-center gap-2">
              <Entrada type="time" aria-label="Horário" className="!w-36" value={h.hora}
                onChange={(e) => mudar('horarios_van', editando.horarios_van.map((x, j) => (j === idx ? { ...x, hora: e.target.value } : x)))} />
              <Selecao aria-label="Chegada no Maanaim" className="!w-auto flex-1" value={h.chegada}
                onChange={(e) => mudar('horarios_van', editando.horarios_van.map((x, j) => (j === idx ? { ...x, chegada: e.target.value } : x)))}>
                {[CHEGADAS.sextaManha, CHEGADAS.sextaTarde, CHEGADAS.sextaNoite].map((c) => <option key={c} value={c}>{c.replace('Chegarei ', 'Chega ')}</option>)}
              </Selecao>
              <Botao variante="perigo" aria-label="Remover horário" onClick={() => mudar('horarios_van', editando.horarios_van.filter((_, j) => j !== idx))}>
                <Trash2 className="size-4" aria-hidden />
              </Botao>
            </div>
          ))}
          <Botao variante="secundario" onClick={() => mudar('horarios_van', [...editando.horarios_van, { hora: '12:00', chegada: CHEGADAS.sextaTarde }])}>
            <Plus className="size-4" aria-hidden /> Adicionar horário
          </Botao>
          <p className="text-sm text-slate-500">Sem horários, a opção “Preciso da van” não aparece na inscrição.</p>
          <Campo rotulo="Lugares em cada van" id="elv">
            <Entrada id="elv" type="number" min={1} max={100} className="!w-32" value={editando.lugares_van} onChange={(e) => mudar('lugares_van', Number(e.target.value))} />
          </Campo>
        </div>

        <Campo rotulo="Aviso na tela inicial da inscrição" id="eai">
          <AreaTexto id="eai" value={editando.aviso_inscricao} onChange={(e) => mudar('aviso_inscricao', e.target.value)} />
        </Campo>
        <Campo rotulo="Aviso na tela da volta" id="eav" ajuda="Aparece para todos no passo “Volta”. Deixe em branco se não houver aviso.">
          <AreaTexto id="eav" value={editando.aviso_volta} onChange={(e) => mudar('aviso_volta', e.target.value)} />
        </Campo>
        <Campo rotulo="Link do grupo de WhatsApp" erro={erros.link_grupo} id="elg" ajuda="Aparece depois que a pessoa se inscreve.">
          <Entrada id="elg" type="url" placeholder="https://chat.whatsapp.com/..." value={editando.link_grupo} onChange={(e) => mudar('link_grupo', e.target.value)} />
        </Campo>
        {mensagem?.tipo === 'erro' && <Aviso tipo="erro">{mensagem.texto}</Aviso>}
        <div className="flex flex-col gap-3 sm:flex-row">
          <Botao grande onClick={salvar} carregando={ocupado}>Salvar evento</Botao>
          <Botao grande variante="secundario" onClick={() => setEditando(null)}>Cancelar</Botao>
        </div>
      </Cartao>
    );
  }

  return (
    <div className="space-y-4">
      <Botao onClick={() => { setErros({}); setMensagem(null); setEditando({ ...NOVO, horarios_van: [...NOVO.horarios_van] }); }}>
        <Plus className="size-4" aria-hidden /> Novo evento
      </Botao>
      {mensagem && <Aviso tipo={mensagem.tipo}>{mensagem.texto}</Aviso>}
      {ctx.eventos.length === 0 && <Aviso tipo="info">Nenhum evento ainda. Crie o primeiro para abrir as inscrições.</Aviso>}
      <ul className="space-y-2.5">
        {ctx.eventos.map((e) => (
          <li key={e.id} className="flex flex-wrap items-center gap-3 rounded-2xl border border-slate-200 bg-white p-4">
            <div className="min-w-0 flex-1">
              <p className="font-bold">{e.nome}</p>
              <p className="text-sm text-slate-600">{dataISOparaBR(e.data)} • {e.local} • {e.regiao}</p>
            </div>
            <span className={`rounded-full px-3 py-1 text-sm font-bold ${e.situacao === 'Aberto' ? 'bg-emerald-100 text-emerald-900' : 'bg-slate-200 text-slate-700'}`}>
              {e.situacao === 'Aberto' ? 'Inscrições abertas' : 'Encerradas'}
            </span>
            <Botao variante="secundario" onClick={() => { setErros({}); setMensagem(null); setEditando({ ...e }); }}>
              <Pencil className="size-4" aria-hidden /> Editar
            </Botao>
            {e.situacao === 'Fechado' && (
              <Botao variante="perigo" onClick={() => setApagando(e)}>
                <Trash2 className="size-4" aria-hidden /> Apagar dados pessoais
              </Botao>
            )}
          </li>
        ))}
      </ul>
      {apagando && (
        <Cartao className="space-y-3 border-red-200">
          <p className="font-bold text-red-900">Apagar os dados pessoais das inscrições de “{apagando.nome}”?</p>
          <p className="text-slate-700">Nome, CPF, nascimento, telefones e dados do pastor serão apagados da planilha. Os números dos relatórios continuam. <strong>Não dá para desfazer.</strong></p>
          <div className="flex flex-col gap-3 sm:flex-row">
            <Botao variante="perigo" carregando={ocupado} onClick={apagarDados}>Sim, apagar dados pessoais</Botao>
            <Botao variante="secundario" onClick={() => setApagando(null)}>Cancelar</Botao>
          </div>
        </Cartao>
      )}
    </div>
  );
}
