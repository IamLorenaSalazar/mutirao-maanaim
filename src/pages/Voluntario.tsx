import { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle, ArrowLeft, ArrowRight, Bus, Cake, CalendarDays, Car, CheckCircle2, Church, ClipboardList, MapPin, MessageCircle, Pencil, Search,
  ShieldCheck, Sunrise, XCircle,
} from 'lucide-react';
import {
  CHEGADAS, CHEGADAS_SEXTA, INSCRICAO_VAZIA, TIPOS_IDA,
  type DadosInscricao, type DadosPublicos, type Evento,
} from '../../shared/tipos';
import {
  dataISOparaBR, erroCelular, erroCPF, erroNascimento, erroNome, formatarCPF, formatarData, formatarTelefone, somenteDigitos,
} from '../../shared/validacao';
import { chamar, ErroApi, guardado, mensagemDe } from '../api';
import { Aviso, Botao, Campo, Entrada, Escolha, irParaPrimeiroErro, Selecao, Selo } from '../components/ui';
import { TelaApp } from '../components/TelaApp';
import { marcarTela, registrarEnvio, registrarEspera } from '../rastreio';
import { IconeRequisitoSvg } from '../components/IconeRequisito';
import { lerPassos, lerRequisitos, textoSelo } from '../../shared/inicio';
import { CampoExtraEntrada, respostaEmTexto } from '../components/CampoExtraEntrada';
import { camposDoEvento, erroCampoExtra, valorDaPlanilha, type CampoExtra, type ValorExtra } from '../../shared/campos';

type EventoPublico = Omit<Evento, 'criado_em'>;
type InscricaoSalva = Record<string, string> & { habilidades_lista: string[] };

type Tela =
  | { t: 'inicio' }
  | { t: 'cpf' }
  | { t: 'nascimento' }
  | { t: 'form'; passo: number; modo: 'nova' | 'editar' | 'reativar' }
  | { t: 'reativar'; inscricao: InscricaoSalva }
  | { t: 'status'; inscricao: InscricaoSalva; recemEnviada?: boolean }
  | { t: 'conflito' }
  | { t: 'encerrado' }
  | { t: 'cancelada' };

type IdPasso = 'dados' | 'voluntariado' | 'igreja' | 'ida' | 'volta' | 'habilidades' | 'extra' | 'conferir';

const NOME_PASSO: Record<IdPasso, string> = {
  dados: 'Seus dados',
  voluntariado: 'Voluntariado',
  igreja: 'Sua igreja',
  ida: 'Ida',
  volta: 'Volta',
  habilidades: 'Habilidades',
  extra: 'Mais informações',
  conferir: 'Conferir e enviar',
};

const CAMPOS_DO_PASSO: Partial<Record<IdPasso, string[]>> = {
  dados: ['nome', 'sexo', 'whatsapp'],
  voluntariado: ['voluntario', 'equipe'],
  igreja: ['igreja', 'municipio_igreja', 'pastor', 'celular_pastor', 'funcao_igreja'],
  ida: ['tipo_ida', 'horario_van_ida', 'municipio_embarque', 'ponto_embarque', 'chegada'],
  volta: ['volta_van', 'municipio_desembarque'],
  habilidades: ['habilidades', 'outra_habilidade'],
  conferir: ['aceite_lgpd'],
};

/** Lista de passos do evento: o passo "Mais informações" só aparece se houver pergunta nele. */
function montarPassos(campos: CampoExtra[]): IdPasso[] {
  const base: IdPasso[] = ['dados', 'voluntariado', 'igreja', 'ida', 'volta', 'habilidades'];
  return [...base, ...(campos.some((c) => c.local === 'extra') ? (['extra'] as IdPasso[]) : []), 'conferir'];
}

/** Em qual passo fica cada campo (inclusive as perguntas extras, pela chave). */
function passoDoCampo(campo: string, campos: CampoExtra[]): IdPasso {
  const extra = campos.find((c) => c.chave === campo);
  if (extra) return extra.local;
  return (Object.entries(CAMPOS_DO_PASSO).find(([, cs]) => cs?.includes(campo))?.[0] as IdPasso) ?? 'conferir';
}

const AVISO_CONFIRMACAO =
  'As confirmações serão feitas após a data limite de inscrição. A confirmação será enviada no grupo de WhatsApp, com a listagem oficial.';

const novoId = () =>
  typeof crypto !== 'undefined' && 'randomUUID' in crypto
    ? crypto.randomUUID()
    : 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
        const r = (Math.random() * 16) | 0;
        return (c === 'x' ? r : (r & 0x3) | 0x8).toString(16);
      });

function validarPasso(passo: IdPasso, d: DadosInscricao, campos: CampoExtra[]): Record<string, string> {
  const e: Record<string, string> = {};
  const set = (k: string, m: string) => m && (e[k] = m);
  if (passo === 'dados') {
    set('nome', erroNome(d.nome));
    set('sexo', d.sexo ? '' : 'Escolha uma opção');
    set('whatsapp', erroCelular(d.whatsapp));
  }
  if (passo === 'voluntariado') {
    set('voluntario', d.voluntario ? '' : 'Escolha Sim ou Não');
    if (d.voluntario === 'Sim') set('equipe', d.equipe ? '' : 'Escolha sua equipe');
  }
  if (passo === 'igreja') {
    set('igreja', d.igreja.trim() ? '' : 'Escreva o nome da sua igreja');
    set('municipio_igreja', d.municipio_igreja ? '' : 'Escolha o município');
    set('pastor', d.pastor.trim() ? '' : 'Escreva o nome do pastor');
    set('celular_pastor', erroCelular(d.celular_pastor));
    set('funcao_igreja', d.funcao_igreja ? '' : 'Escolha uma opção');
  }
  if (passo === 'ida') {
    set('tipo_ida', d.tipo_ida ? '' : 'Escolha como vai chegar');
    if (d.tipo_ida === TIPOS_IDA.van) {
      set('horario_van_ida', d.horario_van_ida ? '' : 'Escolha o horário');
      set('municipio_embarque', d.municipio_embarque ? '' : 'Escolha o município');
      set('ponto_embarque', d.ponto_embarque ? '' : 'Escolha o ponto de embarque');
    }
    if (d.tipo_ida === TIPOS_IDA.propriaSexta) set('chegada', d.chegada ? '' : 'Escolha o horário de chegada');
  }
  if (passo === 'volta') {
    set('volta_van', d.volta_van ? '' : 'Escolha Sim ou Não');
    if (d.volta_van === 'Sim') set('municipio_desembarque', d.municipio_desembarque ? '' : 'Escolha onde vai descer');
  }
  if (passo === 'habilidades') {
    set('habilidades', d.habilidades.length ? '' : 'Escolha pelo menos uma');
    if (d.habilidades.includes('Outras')) set('outra_habilidade', d.outra_habilidade.trim() ? '' : 'Escreva qual é');
  }
  if (passo === 'conferir') set('aceite_lgpd', d.aceite_lgpd ? '' : 'Marque para poder enviar');
  for (const c of campos) if (c.local === passo) set(c.chave, erroCampoExtra(c, d.extras[c.chave]));
  return e;
}

function deSalva(i: InscricaoSalva, campos: CampoExtra[]): DadosInscricao {
  const d: DadosInscricao = { ...INSCRICAO_VAZIA, extras: {} };
  for (const c of campos) d.extras[c.chave] = valorDaPlanilha(c, i[c.chave]);
  for (const k of Object.keys(d) as (keyof DadosInscricao)[]) {
    if (k === 'extras') continue;
    if (k === 'habilidades') d.habilidades = i.habilidades_lista ?? [];
    else if (k === 'aceite_lgpd') d.aceite_lgpd = i.aceite_lgpd === 'Sim';
    else (d as any)[k] = i[k] ?? '';
  }
  return d;
}

export default function Voluntario({ publico, aoRecarregar }: { publico: DadosPublicos; aoRecarregar: () => Promise<DadosPublicos | null> }) {
  const { aparencia, listas, pontos } = publico;
  const eventos = publico.eventos;
  const [eventoId, setEventoId] = useState<string>(() => (eventos.length === 1 ? eventos[0].id : ''));
  const evento = eventos.find((e) => e.id === eventoId) ?? null;
  // "?? []" protege quem ainda tem no aparelho uma versão salva antes das perguntas extras.
  const campos = useMemo(() => camposDoEvento(publico.campos ?? [], evento?.id), [publico.campos, evento?.id]);
  const passos = useMemo(() => montarPassos(campos), [campos]);
  const TOTAL = passos.length;
  const indiceDe = (id: IdPasso) => Math.max(1, passos.indexOf(id) + 1);

  const [tela, setTela] = useState<Tela>({ t: 'inicio' });
  const [cpf, setCpf] = useState('');
  const [nascimento, setNascimento] = useState('');
  const [dados, setDados] = useState<DadosInscricao>(INSCRICAO_VAZIA);
  const [idCliente, setIdCliente] = useState('');
  const [token, setToken] = useState('');
  const [erros, setErros] = useState<Partial<Record<string, string>>>({});
  const [erroGeral, setErroGeral] = useState('');
  const [ocupado, setOcupado] = useState(false);
  const [esperando, setEsperando] = useState(false);
  const [armadilha, setArmadilha] = useState('');
  const [confirmarCancelamento, setConfirmarCancelamento] = useState(false);

  const chaveRascunho = evento ? `mm_rascunho_${evento.id}_${somenteDigitos(cpf)}` : '';

  // Salva o rascunho a cada mudança, para não perder nada se a página fechar.
  useEffect(() => {
    if (tela.t === 'form' && tela.modo === 'nova' && chaveRascunho) {
      guardado.gravar(chaveRascunho, { dados, passo: tela.passo, idCliente });
    }
  }, [dados, tela, chaveRascunho, idCliente]);

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, [tela.t, tela.t === 'form' ? tela.passo : 0]);

  // Acompanhamento de visitas (anônimo): em qual tela a pessoa está.
  const nomeTelaVisita = tela.t === 'form' ? passos[Math.min(tela.passo, passos.length) - 1] : tela.t;
  useEffect(() => {
    marcarTela(nomeTelaVisita);
  }, [nomeTelaVisita]);

  const municipiosPontos = useMemo(
    () => [...new Set(pontos.map((p) => p.municipio))].sort((a, b) => a.localeCompare(b, 'pt-BR')),
    [pontos],
  );

  const mudar = <K extends keyof DadosInscricao>(campo: K, valor: DadosInscricao[K]) => {
    setDados((d) => ({ ...d, [campo]: valor }));
    setErros((e) => ({ ...e, [campo]: '' }));
  };

  const irPara = (t: Tela) => {
    setErroGeral('');
    setErros({});
    setTela(t);
  };

  // ------------------------------------------------------------ ações
  // O acesso da organização tem link próprio (/interno/): aqui todo CPF segue como voluntário.
  function continuarCPF() {
    const erro = erroCPF(cpf);
    if (erro) {
      setErros({ cpf: erro });
      irParaPrimeiroErro();
      return;
    }
    irPara({ t: 'nascimento' });
  }

  async function continuarNascimento() {
    if (!evento) return;
    const erroBasico = somenteDigitos(nascimento).length < 8 ? 'Data incompleta. Use dia/mês/ano, ex.: 25/03/1990' : '';
    if (erroBasico) {
      setErros({ nascimento: erroBasico });
      return;
    }
    setOcupado(true);
    setErroGeral('');
    try {
      // Garante que o formulário está na versão mais nova (perguntas, pontos, listas).
      await aoRecarregar();
      const r = await chamar<{ situacao: string; inscricao?: InscricaoSalva; token?: string }>(
        'POST', '/inscricao/consultar', { evento_id: evento.id, cpf, nascimento }, true, { tentativas: 6 },
      );
      if (r.situacao === 'existente' && r.inscricao && r.token) {
        setToken(r.token);
        irPara({ t: 'status', inscricao: r.inscricao });
      } else if (r.situacao === 'conflito') {
        irPara({ t: 'conflito' });
      } else if (r.situacao === 'encerrado') {
        irPara({ t: 'encerrado' });
      } else if (r.situacao === 'reativar' && r.inscricao && r.token) {
        setToken(r.token);
        irPara({ t: 'reativar', inscricao: r.inscricao });
      } else {
        const rascunho = guardado.ler<{ dados: DadosInscricao; passo: number; idCliente: string }>(chaveRascunho);
        const base = rascunho?.dados
          ? { ...INSCRICAO_VAZIA, ...rascunho.dados, extras: { ...(rascunho.dados.extras ?? {}) } }
          : { ...INSCRICAO_VAZIA, extras: {} };
        setDados({ ...base, cpf: formatarCPF(cpf), nascimento });
        setIdCliente(rascunho?.idCliente || novoId());
        irPara({ t: 'form', passo: Math.min(Math.max(rascunho?.passo ?? 1, 1), TOTAL), modo: 'nova' });
      }
    } catch (e) {
      if (e instanceof ErroApi && Object.keys(e.campos).length) setErros(e.campos);
      else setErroGeral(mensagemDe(e));
    } finally {
      setOcupado(false);
    }
  }

  function avancar() {
    if (tela.t !== 'form' || !evento) return;
    const e = validarPasso(passos[tela.passo - 1], dados, campos);
    if (Object.keys(e).length) {
      setErros(e);
      irParaPrimeiroErro();
      return;
    }
    if (tela.passo < TOTAL) irPara({ ...tela, passo: tela.passo + 1 });
    else enviar();
  }

  function voltar() {
    if (tela.t !== 'form') return;
    if (tela.passo > 1) irPara({ ...tela, passo: tela.passo - 1 });
    else if (tela.modo === 'editar') consultarDeNovo();
    else irPara({ t: 'nascimento' });
  }

  async function enviar() {
    if (tela.t !== 'form' || !evento) return;
    setOcupado(true);
    setErroGeral('');
    // Com muita gente enviando ao mesmo tempo, tenta de novo sozinho por até ~45 s.
    // É seguro: o código do envio (id_cliente) impede que vire duas inscrições.
    const opcoes = {
      tentativas: 10,
      aoAguardar: () => {
        setEsperando(true);
        registrarEspera();
      },
    };
    try {
      const r =
        tela.modo === 'nova'
          ? await chamar<{ inscricao: InscricaoSalva; token: string }>(
              'POST', '/inscricao', { evento_id: evento.id, dados, id_cliente: idCliente, site: armadilha }, true, opcoes,
            )
          : tela.modo === 'reativar'
            ? await chamar<{ inscricao: InscricaoSalva; token: string }>('POST', '/inscricao/reativar', { token, dados }, true, opcoes)
            : await chamar<{ inscricao: InscricaoSalva; token?: string }>('PUT', '/inscricao', { token, dados }, true, opcoes);
      setEsperando(false);
      if (r.token) setToken(r.token);
      guardado.apagar(chaveRascunho);
      if (tela.modo !== 'editar') registrarEnvio(true);
      irPara({ t: 'status', inscricao: r.inscricao, recemEnviada: true });
    } catch (e) {
      // Só conta como erro o que é falha de conexão ou do servidor (não campo inválido).
      if (!(e instanceof ErroApi) || e.status === 0 || e.status >= 500) registrarEnvio(false);
      if (e instanceof ErroApi && Object.keys(e.campos).length) {
        setErros(e.campos);
        const campo = Object.keys(e.campos)[0];
        if (campo === 'cpf' || campo === 'nascimento') {
          irPara({ t: 'nascimento' });
          setErros(e.campos);
        } else {
          const conhecido = campos.some((c) => c.chave === campo) || Object.values(CAMPOS_DO_PASSO).some((cs) => cs?.includes(campo));
          if (conhecido) {
            setTela({ ...tela, passo: indiceDe(passoDoCampo(campo, campos)) });
            setErroGeral(e.message);
          } else {
            // A organização criou uma pergunta enquanto a página estava aberta: atualiza e leva até ela.
            const novo = await aoRecarregar();
            const novosCampos = camposDoEvento(novo?.campos ?? [], evento.id);
            const novosPassos = montarPassos(novosCampos);
            setTela({ ...tela, passo: Math.max(1, novosPassos.indexOf(passoDoCampo(campo, novosCampos)) + 1) });
            setErroGeral('O formulário ganhou perguntas novas. Responda e toque em enviar de novo.');
          }
          irParaPrimeiroErro();
        }
      } else {
        setErroGeral(mensagemDe(e));
      }
    } finally {
      setOcupado(false);
      setEsperando(false);
    }
  }

  async function consultarDeNovo() {
    if (!evento) return;
    setOcupado(true);
    try {
      const r = await chamar<{ situacao: string; inscricao?: InscricaoSalva; token?: string }>(
        'POST', '/inscricao/consultar', { evento_id: evento.id, cpf, nascimento }, true, { tentativas: 6 },
      );
      if (r.situacao === 'existente' && r.inscricao && r.token) {
        setToken(r.token);
        irPara({ t: 'status', inscricao: r.inscricao });
      } else irPara({ t: 'inicio' });
    } catch (e) {
      setErroGeral(mensagemDe(e));
    } finally {
      setOcupado(false);
    }
  }

  async function cancelar() {
    setOcupado(true);
    setErroGeral('');
    try {
      await chamar('POST', '/inscricao/cancelar', { token }, true);
      setConfirmarCancelamento(false);
      irPara({ t: 'cancelada' });
    } catch (e) {
      setErroGeral(mensagemDe(e));
    } finally {
      setOcupado(false);
    }
  }

  function recomecar() {
    setCpf('');
    setNascimento('');
    setDados(INSCRICAO_VAZIA);
    setToken('');
    setConfirmarCancelamento(false);
    irPara({ t: 'inicio' });
    aoRecarregar();
  }

  // O link do grupo vem junto com a inscrição (o servidor não o mostra para quem não se inscreveu).
  const linkGrupo = (tela.t === 'status' ? tela.inscricao.link_grupo : '') || evento?.link_grupo || aparencia.link_grupo_padrao;
  const erroBox = erroGeral ? <Aviso tipo="erro">{erroGeral}</Aviso> : null;

  // ------------------------------------------------------------ telas
  const rodapeTexto = aparencia.texto_rodape ? <p className="text-center text-xs text-slate-400">{aparencia.texto_rodape}</p> : null;
  const chip = 'inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-1.5 text-sm font-semibold';
  const requisitosInicio = lerRequisitos(aparencia.inicio_requisitos ?? '');
  const passosInicio = lerPassos(aparencia.inicio_passos ?? '');

  if (tela.t === 'inicio' || !evento) {
    const fechado = evento?.situacao === 'Fechado';
    return (
      <TelaApp
        aparencia={aparencia}
        capa={
          evento ? (
            <div className="space-y-3">
              {eventos.length > 1 && (
                <button type="button" onClick={() => setEventoId('')} className={`${chip} min-h-9`}>
                  <ArrowLeft className="size-4" aria-hidden /> Outros eventos
                </button>
              )}
              {textoSelo(aparencia.inicio_selo, evento.regiao) && (
                <p className="font-destaque text-xs font-bold uppercase tracking-widest text-white/75">{textoSelo(aparencia.inicio_selo, evento.regiao)}</p>
              )}
              <h1 className="text-[1.8rem] font-extrabold leading-tight">{evento.nome}</h1>
              <div className="flex flex-wrap gap-2">
                <span className={chip}><CalendarDays className="size-4" aria-hidden />{dataISOparaBR(evento.data)}</span>
                {evento.local && <span className={chip}><MapPin className="size-4" aria-hidden />{evento.local}</span>}
              </div>
            </div>
          ) : (
            <h1 className="text-[1.7rem] font-extrabold leading-tight">{eventos.length ? 'Escolha o mutirão' : 'Inscrições'}</h1>
          )
        }
        acoes={
          evento ? (
            <Botao grande onClick={() => irPara({ t: 'cpf' })}>
              {fechado ? <Search className="size-5" aria-hidden /> : <ClipboardList className="size-5" aria-hidden />}
              {fechado ? aparencia.inicio_botao_fechado : aparencia.inicio_botao}
            </Botao>
          ) : undefined
        }
      >
        {eventos.length === 0 && (aparencia.inicio_sem_evento_titulo || aparencia.inicio_sem_evento_texto) && (
          <Aviso tipo="info" titulo={aparencia.inicio_sem_evento_titulo || undefined}>
            {aparencia.inicio_sem_evento_texto || undefined}
          </Aviso>
        )}
        {eventos.length > 1 && !evento && (
          <Escolha
            opcoes={eventos.map((e) => ({
              valor: e.id,
              rotulo: e.nome,
              detalhe: `${dataISOparaBR(e.data)}${e.local ? ` • ${e.local}` : ''}${e.situacao === 'Fechado' ? ' • inscrições encerradas' : ''}`,
              icone: <CalendarDays className="size-6 text-primaria" />,
            }))}
            valor={eventoId}
            aoMudar={(v) => setEventoId(v)}
          />
        )}
        {evento && (
          <>
            {fechado ? (
              (aparencia.inicio_fechado_titulo || aparencia.inicio_fechado_texto) && (
                <Aviso tipo="alerta" titulo={aparencia.inicio_fechado_titulo || undefined}>{aparencia.inicio_fechado_texto || undefined}</Aviso>
              )
            ) : (
              evento.aviso_inscricao && <Aviso tipo="info">{evento.aviso_inscricao}</Aviso>
            )}
            {requisitosInicio.length > 0 && (
              <section className="space-y-3">
                {aparencia.inicio_requisitos_titulo && (
                  <h2 className="font-sans text-sm font-bold uppercase tracking-wider text-slate-500">{aparencia.inicio_requisitos_titulo}</h2>
                )}
                <ul className="divide-y divide-slate-100 overflow-hidden rounded-2xl border border-slate-200">
                  {requisitosInicio.map((r, i) => (
                    <li key={i} className="flex items-center gap-3 px-4 py-3.5">
                      <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-primaria/10 text-primaria">
                        <IconeRequisitoSvg icone={r.icone} className="size-5" />
                      </span>
                      <span className="font-medium text-slate-800">{r.texto}</span>
                    </li>
                  ))}
                </ul>
              </section>
            )}
            {passosInicio.length > 0 && (
              <section className="space-y-3">
                {aparencia.inicio_passos_titulo && (
                  <h2 className="font-sans text-sm font-bold uppercase tracking-wider text-slate-500">{aparencia.inicio_passos_titulo}</h2>
                )}
                <ol className="space-y-3">
                  {passosInicio.map((t, n) => (
                    <li key={n} className="flex items-center gap-3">
                      <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-secundaria text-sm font-bold text-white">{n + 1}</span>
                      <span className="text-slate-700">{t}</span>
                    </li>
                  ))}
                </ol>
              </section>
            )}
          </>
        )}
        {rodapeTexto && <div className="pt-2">{rodapeTexto}</div>}
      </TelaApp>
    );
  }

  if (tela.t === 'cpf') {
    return (
      <TelaApp
        aparencia={aparencia}
        titulo="Identificação"
        aoVoltar={() => irPara({ t: 'inicio' })}
        acoes={
          <Botao grande type="submit" form="form-cpf" carregando={ocupado}>
            Continuar <ArrowRight className="size-5" aria-hidden />
          </Botao>
        }
      >
        <div>
          <h2 className="text-2xl font-bold text-slate-900">Qual é o seu CPF?</h2>
          <p className="mt-1 text-slate-600">Só os números. Os pontos aparecem sozinhos.</p>
        </div>
        <form
          id="form-cpf"
          onSubmit={(e) => {
            e.preventDefault();
            continuarCPF();
          }}
        >
          <Campo rotulo="CPF" erro={erros.cpf} id="cpf">
            <Entrada
              id="cpf"
              inputMode="numeric"
              autoComplete="off"
              placeholder="000.000.000-00"
              className="text-center text-2xl tracking-wider"
              value={cpf}
              erro={!!erros.cpf}
              onChange={(e) => {
                setCpf(formatarCPF(e.target.value));
                setErros({});
              }}
              autoFocus
            />
          </Campo>
        </form>
        {erroBox}
      </TelaApp>
    );
  }

  if (tela.t === 'nascimento') {
    return (
      <TelaApp
        aparencia={aparencia}
        titulo="Identificação"
        aoVoltar={() => irPara({ t: 'cpf' })}
        acoes={
          <Botao grande type="submit" form="form-nasc" carregando={ocupado}>
            Continuar <ArrowRight className="size-5" aria-hidden />
          </Botao>
        }
      >
        <div>
          <h2 className="text-2xl font-bold text-slate-900">Quando você nasceu?</h2>
          <p className="mt-1 text-slate-600">Usamos para confirmar que é você e para conferir a idade mínima de 18 anos.</p>
        </div>
        <form
          id="form-nasc"
          onSubmit={(e) => {
            e.preventDefault();
            continuarNascimento();
          }}
        >
          <Campo rotulo="Data de nascimento" erro={erros.nascimento} id="nasc" ajuda="Dia, mês e ano. Ex.: 25/03/1990">
            <Entrada
              id="nasc"
              inputMode="numeric"
              placeholder="DD/MM/AAAA"
              className="text-center text-2xl tracking-wider"
              value={nascimento}
              erro={!!erros.nascimento}
              onChange={(e) => {
                setNascimento(formatarData(e.target.value));
                setErros({});
              }}
              autoFocus
            />
          </Campo>
        </form>
        <div className="flex items-center justify-between rounded-2xl bg-slate-50 px-4 py-3">
          <span className="text-slate-600">CPF <strong className="text-slate-900">{cpf}</strong></span>
          <button type="button" onClick={() => irPara({ t: 'cpf' })} className="min-h-10 rounded-xl px-2 font-semibold text-secundaria">Corrigir</button>
        </div>
        {erroBox}
      </TelaApp>
    );
  }

  if (tela.t === 'reativar') {
    return (
      <TelaApp
        aparencia={aparencia}
        titulo="Inscrição cancelada"
        aoVoltar={recomecar}
        acoes={
          <>
            <Botao
              grande
              onClick={() => {
                // Começa com os dados de antes; o aceite da LGPD é pedido de novo.
                setDados({ ...deSalva(tela.inscricao, campos), cpf: formatarCPF(cpf), nascimento, aceite_lgpd: false });
                irPara({ t: 'form', passo: 1, modo: 'reativar' });
              }}
            >
              Quero me inscrever de novo <ArrowRight className="size-5" aria-hidden />
            </Botao>
            <Botao grande variante="secundario" onClick={recomecar}>Voltar ao início</Botao>
          </>
        }
      >
        <div className="flex flex-col items-center gap-4 pt-8 text-center">
          <span className="flex size-20 items-center justify-center rounded-full bg-amber-100 text-amber-700">
            <AlertTriangle className="size-10" aria-hidden />
          </span>
          <h2 className="text-2xl font-bold">Você cancelou sua inscrição</h2>
          <p className="max-w-sm text-lg leading-relaxed text-slate-600">
            Quer se inscrever de novo? Seus dados anteriores já vêm preenchidos: é só conferir e enviar.
          </p>
        </div>
      </TelaApp>
    );
  }

  if (tela.t === 'conflito' || tela.t === 'encerrado' || tela.t === 'cancelada') {
    const textos = {
      conflito: ['Este CPF já tem uma inscrição', 'A data de nascimento não confere com a inscrição já feita. Confira a data ou procure a organização do mutirão.'],
      encerrado: ['Inscrições encerradas', 'Não encontramos inscrição com este CPF, e o prazo para novas inscrições já terminou.'],
      cancelada: ['Inscrição cancelada', 'Sua inscrição foi cancelada. Se mudar de ideia, você pode se inscrever de novo enquanto as inscrições estiverem abertas.'],
    } as const;
    const [titulo, texto] = textos[tela.t];
    const Icone = tela.t === 'cancelada' ? CheckCircle2 : AlertTriangle;
    return (
      <TelaApp
        aparencia={aparencia}
        titulo={titulo}
        aoVoltar={recomecar}
        acoes={
          <>
            {tela.t === 'conflito' && (
              <Botao grande variante="secundario" onClick={() => irPara({ t: 'nascimento' })}>
                <Pencil className="size-5" aria-hidden /> Corrigir a data
              </Botao>
            )}
            <Botao grande onClick={recomecar}>Voltar ao início</Botao>
          </>
        }
      >
        <div className="flex flex-col items-center gap-4 pt-8 text-center">
          <span className={`flex size-20 items-center justify-center rounded-full ${tela.t === 'cancelada' ? 'bg-emerald-100 text-emerald-700' : 'bg-amber-100 text-amber-700'}`}>
            <Icone className="size-10" aria-hidden />
          </span>
          <h2 className="text-2xl font-bold">{titulo}</h2>
          <p className="max-w-sm text-lg leading-relaxed text-slate-600">{texto}</p>
        </div>
      </TelaApp>
    );
  }

  if (tela.t === 'status') {
    const i = tela.inscricao;
    const aberto = evento.situacao === 'Aberto';
    return (
      <TelaApp
        aparencia={aparencia}
        titulo="Minha inscrição"
        aoVoltar={recomecar}
        acoes={
          linkGrupo ? (
            <a
              href={linkGrupo}
              target="_blank"
              rel="noopener noreferrer"
              className="flex min-h-14 w-full items-center justify-center gap-2 rounded-2xl bg-[#1f9d55] px-6 text-lg font-semibold text-white shadow-md transition active:scale-[0.98]"
            >
              <MessageCircle className="size-6" aria-hidden /> Entrar no grupo do WhatsApp
            </a>
          ) : (
            <Botao grande variante="secundario" onClick={recomecar}>Sair</Botao>
          )
        }
      >
        <div className="flex flex-col items-center gap-3 text-center">
          <span className={`flex size-20 items-center justify-center rounded-full ${tela.recemEnviada ? 'bg-emerald-100 text-emerald-700' : 'bg-primaria/10 text-primaria'}`}>
            {tela.recemEnviada ? <CheckCircle2 className="size-10" aria-hidden /> : <ClipboardList className="size-9" aria-hidden />}
          </span>
          <h2 className="text-2xl font-bold">{tela.recemEnviada ? 'Inscrição recebida!' : 'Sua inscrição'}</h2>
          <p className="text-lg font-medium text-slate-700">{i.nome}</p>
          <Selo status={i.status} />
        </div>
        {i.status === 'Confirmada' ? (
          <Aviso tipo="sucesso" titulo="Inscrição confirmada">Você está autorizado a participar do mutirão. Acompanhe os avisos no grupo de WhatsApp.</Aviso>
        ) : i.status === 'Recusada' ? (
          <Aviso tipo="erro" titulo="Inscrição não confirmada">Para saber mais, procure a organização do mutirão.</Aviso>
        ) : (
          <Aviso tipo="alerta" titulo="Importante">
            {AVISO_CONFIRMACAO}
            {'\n'}Só depois da confirmação você está autorizado a entrar no Maanaim.
          </Aviso>
        )}
        <section className="space-y-3">
          <h3 className="text-sm font-bold uppercase tracking-wider text-slate-500">Resumo</h3>
          <Resumo d={deSalva(i, campos)} campos={campos} />
        </section>
        {erroBox}
        {aberto && !confirmarCancelamento && (
          <div className="grid gap-3">
            <Botao
              grande
              variante="secundario"
              onClick={() => {
                setDados(deSalva(i, campos));
                irPara({ t: 'form', passo: 1, modo: 'editar' });
              }}
            >
              <Pencil className="size-5" aria-hidden /> Alterar dados
            </Botao>
            <Botao grande variante="perigo" onClick={() => setConfirmarCancelamento(true)}>
              <XCircle className="size-5" aria-hidden /> Cancelar inscrição
            </Botao>
          </div>
        )}
        {confirmarCancelamento && (
          <div className="space-y-3 rounded-2xl border-2 border-red-200 bg-red-50 p-4">
            <p className="font-semibold text-red-900">Tem certeza que quer cancelar sua inscrição?</p>
            <div className="grid gap-3">
              <Botao grande variante="perigo" carregando={ocupado} onClick={cancelar}>Sim, cancelar</Botao>
              <Botao grande variante="secundario" onClick={() => setConfirmarCancelamento(false)}>Não, manter</Botao>
            </div>
          </div>
        )}
        {!aberto && <p className="text-slate-600">As inscrições estão encerradas. Para mudar algo, procure a organização.</p>}
      </TelaApp>
    );
  }

  // ------------------------------------------------------------ formulário
  const passo = Math.min(tela.passo, TOTAL);
  const idPasso = passos[passo - 1];
  const mudarExtra = (chave: string, v: ValorExtra) => {
    setDados((d) => ({ ...d, extras: { ...d.extras, [chave]: v } }));
    setErros((e) => ({ ...e, [chave]: '' }));
  };
  const pontosDoMunicipio = pontos
    .filter((p) => p.municipio === dados.municipio_embarque)
    .map((p) => p.nome)
    .sort((a, b) => a.localeCompare(b, 'pt-BR'));
  const habilidades = [...listas.habilidade, 'Outras'];
  const temVan = evento.horarios_van.length > 0 && pontos.length > 0;

  return (
    <TelaApp
      aparencia={aparencia}
      titulo={NOME_PASSO[idPasso]}
      aoVoltar={voltar}
      direita={`${passo} de ${TOTAL}`}
      progresso={passo / TOTAL}
      chave={passo}
      acoes={
        <Botao grande onClick={avancar} carregando={ocupado}>
          {passo < TOTAL ? (
            <>Próximo <ArrowRight className="size-5" aria-hidden /></>
          ) : tela.modo === 'editar' ? (
            'Salvar alterações'
          ) : (
            'Enviar inscrição'
          )}
        </Botao>
      }
    >
        {tela.modo === 'editar' && idPasso === 'dados' && <Aviso tipo="info">Você está alterando sua inscrição. No final, toque em “Salvar alterações”.</Aviso>}
        {tela.modo === 'reativar' && idPasso === 'dados' && (
          <Aviso tipo="info">Seus dados da inscrição anterior já estão preenchidos. Confira cada passo e, no final, toque em “Enviar inscrição”.</Aviso>
        )}

        {idPasso === 'dados' && (
          <>
            <Campo rotulo="Nome completo" erro={erros.nome} id="nome">
              <Entrada id="nome" autoComplete="name" className="uppercase" value={dados.nome} erro={!!erros.nome}
                onChange={(e) => mudar('nome', e.target.value.toUpperCase())} placeholder="Seu nome e sobrenome" />
            </Campo>
            <Campo rotulo="Sexo" erro={erros.sexo}>
              <Escolha colunas={2} valor={dados.sexo} erro={!!erros.sexo} aoMudar={(v) => mudar('sexo', v)}
                opcoes={[{ valor: 'M', rotulo: 'Masculino' }, { valor: 'F', rotulo: 'Feminino' }]} />
            </Campo>
            <Campo rotulo="WhatsApp (com DDD)" erro={erros.whatsapp} id="wa">
              <Entrada id="wa" type="tel" inputMode="tel" autoComplete="tel-national" value={dados.whatsapp} erro={!!erros.whatsapp}
                onChange={(e) => mudar('whatsapp', formatarTelefone(e.target.value))} placeholder="(27) 99999-9999" />
            </Campo>
          </>
        )}

        {idPasso === 'voluntariado' && (
          <>
            <Campo rotulo="Você já atua como voluntário no Maanaim de Marechal Floriano neste ano?" erro={erros.voluntario}>
              <Escolha colunas={2} valor={dados.voluntario} erro={!!erros.voluntario}
                aoMudar={(v) => { mudar('voluntario', v); if (v === 'Não') mudar('equipe', ''); }}
                opcoes={[{ valor: 'Sim', rotulo: 'Sim' }, { valor: 'Não', rotulo: 'Não' }]} />
            </Campo>
            {dados.voluntario === 'Sim' && (
              <Campo rotulo="Qual é a sua equipe?" erro={erros.equipe} id="equipe" ajuda="Preencha só se você atua nos seminários regulares do Maanaim.">
                <Selecao id="equipe" value={dados.equipe} erro={!!erros.equipe} onChange={(e) => mudar('equipe', e.target.value)}>
                  <option value="">Toque para escolher</option>
                  {listas.equipe.map((x) => <option key={x}>{x}</option>)}
                </Selecao>
              </Campo>
            )}
            {dados.voluntario === 'Não' && (
              <Aviso tipo="info">Sem problema! Antes de começar as atividades, você será encaminhado para um setor. As informações serão passadas no dia.</Aviso>
            )}
          </>
        )}

        {idPasso === 'igreja' && (
          <>
            <Aviso tipo="info">Só pode participar quem tem a ciência do ministério local. Informe os dados do seu pastor corretamente para que a organização possa entrar em contato.</Aviso>
            <Campo rotulo="Nome da sua igreja" erro={erros.igreja} id="igreja">
              <Entrada id="igreja" className="uppercase" value={dados.igreja} erro={!!erros.igreja}
                onChange={(e) => mudar('igreja', e.target.value.toUpperCase())} placeholder="Ex.: ICM JARDIM CAMBURI" />
            </Campo>
            <Campo rotulo="Município da igreja" erro={erros.municipio_igreja} id="munig">
              <Selecao id="munig" value={dados.municipio_igreja} erro={!!erros.municipio_igreja} onChange={(e) => mudar('municipio_igreja', e.target.value)}>
                <option value="">Toque para escolher</option>
                {listas.municipio_igreja.map((x) => <option key={x}>{x}</option>)}
              </Selecao>
            </Campo>
            <Campo rotulo="Nome do pastor local" erro={erros.pastor} id="pastor">
              <Entrada id="pastor" className="uppercase" value={dados.pastor} erro={!!erros.pastor}
                onChange={(e) => mudar('pastor', e.target.value.toUpperCase())} placeholder="Nome do seu pastor" />
            </Campo>
            <Campo rotulo="Celular do pastor (com DDD)" erro={erros.celular_pastor} id="celp">
              <Entrada id="celp" type="tel" inputMode="tel" value={dados.celular_pastor} erro={!!erros.celular_pastor}
                onChange={(e) => mudar('celular_pastor', formatarTelefone(e.target.value))} placeholder="(27) 99999-9999" />
            </Campo>
            <Campo rotulo="Sua função na igreja" erro={erros.funcao_igreja} id="func">
              <Selecao id="func" value={dados.funcao_igreja} erro={!!erros.funcao_igreja} onChange={(e) => mudar('funcao_igreja', e.target.value)}>
                <option value="">Toque para escolher</option>
                {listas.funcao_igreja.map((x) => <option key={x}>{x}</option>)}
              </Selecao>
            </Campo>
          </>
        )}

        {idPasso === 'ida' && (
          <>
            <Campo rotulo="Como você vai chegar ao Maanaim?" erro={erros.tipo_ida}>
              <Escolha
                valor={dados.tipo_ida}
                erro={!!erros.tipo_ida}
                aoMudar={(v) => {
                  setDados((d) => ({
                    ...d,
                    tipo_ida: v,
                    horario_van_ida: v === TIPOS_IDA.van ? d.horario_van_ida : '',
                    municipio_embarque: v === TIPOS_IDA.van ? d.municipio_embarque : '',
                    ponto_embarque: v === TIPOS_IDA.van ? d.ponto_embarque : '',
                    chegada: v === TIPOS_IDA.propriaSabado ? CHEGADAS.sabadoCedo : v === TIPOS_IDA.propriaSexta && CHEGADAS_SEXTA.includes(d.chegada as any) ? d.chegada : '',
                  }));
                  setErros({});
                }}
                opcoes={[
                  { valor: TIPOS_IDA.propriaSexta, rotulo: 'Vou de carro próprio na sexta-feira', icone: <Car className="size-7 text-primaria" /> },
                  { valor: TIPOS_IDA.propriaSabado, rotulo: 'Vou de carro próprio no sábado', detalhe: 'Precisa chegar antes das 07:00h', icone: <Sunrise className="size-7 text-primaria" /> },
                  ...(temVan
                    ? [{ valor: TIPOS_IDA.van, rotulo: 'Preciso da van', detalhe: 'A van sai somente na sexta-feira', icone: <Bus className="size-7 text-primaria" /> }]
                    : []),
                ]}
              />
            </Campo>

            {dados.tipo_ida === TIPOS_IDA.propriaSexta && (
              <Campo rotulo="Que horas você chega na sexta-feira?" erro={erros.chegada}>
                <Escolha valor={dados.chegada} erro={!!erros.chegada} aoMudar={(v) => mudar('chegada', v)}
                  opcoes={CHEGADAS_SEXTA.map((c) => ({ valor: c, rotulo: c.replace('Chegarei ', '').replace(/^./, (l) => l.toUpperCase()) }))} />
              </Campo>
            )}

            {dados.tipo_ida === TIPOS_IDA.propriaSabado && (
              <Aviso tipo="alerta" titulo="Chegada no sábado">Chegue ao Maanaim antes das 07:00h.</Aviso>
            )}

            {dados.tipo_ida === TIPOS_IDA.van && (
              <div className="space-y-6 border-t border-slate-200 pt-5">
                <Aviso tipo="info" titulo="A van sai somente na sexta-feira">
                  {`Há pontos de embarque em: ${municipiosPontos.join(', ')}.`}
                </Aviso>
                <Campo rotulo="1º Escolha o horário da van" erro={erros.horario_van_ida}>
                  <Escolha
                    valor={dados.horario_van_ida}
                    erro={!!erros.horario_van_ida}
                    aoMudar={(v) => {
                      const h = evento.horarios_van.find((x) => x.hora === v);
                      setDados((d) => ({ ...d, horario_van_ida: v, chegada: h?.chegada ?? '' }));
                      setErros((e) => ({ ...e, horario_van_ida: '' }));
                    }}
                    opcoes={evento.horarios_van.map((h) => ({
                      valor: h.hora,
                      rotulo: `Sexta-feira às ${h.hora}`,
                      detalhe: Number(h.hora.slice(0, 2)) < 12 ? 'Manhã' : Number(h.hora.slice(0, 2)) < 18 ? 'Tarde' : 'Noite',
                    }))}
                  />
                </Campo>
                <Campo rotulo="2º Município onde vai embarcar" erro={erros.municipio_embarque} id="mune">
                  <Selecao id="mune" value={dados.municipio_embarque} erro={!!erros.municipio_embarque}
                    onChange={(e) => { setDados((d) => ({ ...d, municipio_embarque: e.target.value, ponto_embarque: '' })); setErros((x) => ({ ...x, municipio_embarque: '' })); }}>
                    <option value="">Toque para escolher</option>
                    {municipiosPontos.map((m) => <option key={m}>{m}</option>)}
                  </Selecao>
                </Campo>
                <Campo rotulo="3º Ponto de embarque" erro={erros.ponto_embarque} id="ponto">
                  <Selecao id="ponto" value={dados.ponto_embarque} erro={!!erros.ponto_embarque} disabled={!dados.municipio_embarque}
                    onChange={(e) => mudar('ponto_embarque', e.target.value)}>
                    <option value="">{dados.municipio_embarque ? 'Toque para escolher' : 'Escolha o município primeiro'}</option>
                    {pontosDoMunicipio.map((p) => <option key={p}>{p}</option>)}
                  </Selecao>
                </Campo>
              </div>
            )}
          </>
        )}

        {idPasso === 'volta' && (
          <>
            {evento.aviso_volta && <Aviso tipo="alerta" titulo="Atenção">{evento.aviso_volta}</Aviso>}
            <Campo rotulo="Você vai voltar de van?" erro={erros.volta_van}>
              <Escolha colunas={2} valor={dados.volta_van} erro={!!erros.volta_van}
                aoMudar={(v) => { mudar('volta_van', v); if (v === 'Não') mudar('municipio_desembarque', ''); }}
                opcoes={[{ valor: 'Sim', rotulo: 'Sim, vou voltar de van' }, { valor: 'Não', rotulo: 'Não' }]} />
            </Campo>
            {dados.volta_van === 'Sim' && (
              <Campo rotulo="Em qual município você vai descer?" erro={erros.municipio_desembarque} id="mund">
                <Selecao id="mund" value={dados.municipio_desembarque} erro={!!erros.municipio_desembarque} onChange={(e) => mudar('municipio_desembarque', e.target.value)}>
                  <option value="">Toque para escolher</option>
                  {municipiosPontos.map((m) => <option key={m}>{m}</option>)}
                </Selecao>
              </Campo>
            )}
          </>
        )}

        {idPasso === 'habilidades' && (
          <>
            <Aviso tipo="info">Se for trabalhar com ferramentas próprias, leve-as. Ao chegar, registre as ferramentas na portaria para o controle de entrada e saída.</Aviso>
            <Campo rotulo="Quais são as suas habilidades?" ajuda="Pode marcar mais de uma." erro={erros.habilidades}>
              <Escolha
                multipla
                colunas={2}
                valor={dados.habilidades}
                erro={!!erros.habilidades}
                aoMudar={(v) => {
                  const tem = dados.habilidades.includes(v);
                  mudar('habilidades', tem ? dados.habilidades.filter((h) => h !== v) : [...dados.habilidades, v]);
                  if (v === 'Outras' && tem) mudar('outra_habilidade', '');
                }}
                opcoes={habilidades.map((h) => ({ valor: h, rotulo: h }))}
              />
            </Campo>
            {dados.habilidades.includes('Outras') && (
              <Campo rotulo="Qual outra habilidade?" erro={erros.outra_habilidade} id="outra">
                <Entrada id="outra" className="uppercase" value={dados.outra_habilidade} erro={!!erros.outra_habilidade}
                  onChange={(e) => mudar('outra_habilidade', e.target.value.toUpperCase())} placeholder="Ex.: PINTOR" />
              </Campo>
            )}
          </>
        )}

        {idPasso === 'conferir' && (
          <>
            <p className="text-slate-700">Confira suas respostas. Se algo estiver errado, toque em <strong>Alterar</strong>.</p>
            <Resumo d={dados} campos={campos} aoAlterar={(p) => irPara({ ...tela, passo: indiceDe(p) })} />
            <Aviso tipo="alerta" titulo="Importante">{AVISO_CONFIRMACAO}</Aviso>
            <div data-campo-erro={erros.aceite_lgpd ? 'sim' : undefined} className="space-y-1.5">
              <label className={`flex cursor-pointer items-start gap-3 rounded-2xl border-2 p-4 ${erros.aceite_lgpd ? 'border-red-300' : 'border-slate-200'} bg-white`}>
                <input
                  type="checkbox"
                  className="mt-1 size-6 shrink-0 accent-[var(--cor-primaria)]"
                  checked={dados.aceite_lgpd}
                  onChange={(e) => mudar('aceite_lgpd', e.target.checked)}
                />
                <span className="leading-relaxed text-slate-800">{aparencia.texto_lgpd}</span>
              </label>
              {erros.aceite_lgpd && <p className="font-medium text-red-700">{erros.aceite_lgpd}</p>}
            </div>
            {/* Campo invisível: pessoas não veem, robôs preenchem. */}
            <div aria-hidden className="absolute -left-[9999px] h-0 w-0 overflow-hidden">
              <label>Site<input tabIndex={-1} autoComplete="off" value={armadilha} onChange={(e) => setArmadilha(e.target.value)} /></label>
            </div>
          </>
        )}

        {idPasso === 'extra' && campos.some((c) => c.local === 'extra') && (
          <p className="text-slate-700">Só mais algumas perguntas da organização.</p>
        )}
        {campos
          .filter((c) => c.local === idPasso)
          .map((c) => (
            <CampoExtraEntrada key={c.chave} campo={c} valor={dados.extras[c.chave]} erro={erros[c.chave]} aoMudar={(v) => mudarExtra(c.chave, v)} />
          ))}

        {esperando && (
          <Aviso tipo="info" titulo="Muitas pessoas enviando agora">
            Estamos tentando de novo automaticamente. Não feche esta página: sua inscrição não será duplicada.
          </Aviso>
        )}
        {erroBox}
    </TelaApp>
  );
}

function Resumo({ d, campos, aoAlterar }: { d: DadosInscricao; campos: CampoExtra[]; aoAlterar?: (passo: IdPasso) => void }) {
  const ida =
    d.tipo_ida === TIPOS_IDA.van
      ? `Van na sexta às ${d.horario_van_ida}\nEmbarque: ${d.municipio_embarque} • ${d.ponto_embarque}`
      : d.tipo_ida === TIPOS_IDA.propriaSabado
        ? 'Carro próprio no sábado, antes das 07:00h'
        : `Carro próprio na sexta-feira\n${d.chegada}`;
  const blocos: { passo: IdPasso; titulo: string; linhas: [string, string][] }[] = [
    { passo: 'dados', titulo: 'Seus dados', linhas: [['Nome', d.nome], ['Sexo', d.sexo === 'M' ? 'Masculino' : d.sexo === 'F' ? 'Feminino' : ''], ['WhatsApp', d.whatsapp], ['CPF', d.cpf], ['Nascimento', d.nascimento]] },
    { passo: 'voluntariado', titulo: 'Voluntariado', linhas: [['Já é voluntário', d.voluntario], ...(d.equipe ? [['Equipe', d.equipe] as [string, string]] : [])] },
    { passo: 'igreja', titulo: 'Sua igreja', linhas: [['Igreja', `${d.igreja} (${d.municipio_igreja})`], ['Pastor', `${d.pastor} • ${d.celular_pastor}`], ['Função', d.funcao_igreja]] },
    { passo: 'ida', titulo: 'Ida', linhas: [['Chegada', ida]] },
    { passo: 'volta', titulo: 'Volta', linhas: [['Volta de van', d.volta_van === 'Sim' ? `Sim • desce em ${d.municipio_desembarque}` : d.volta_van]] },
    { passo: 'habilidades', titulo: 'Habilidades', linhas: [['', d.habilidades.map((h) => (h === 'Outras' ? d.outra_habilidade || 'Outras' : h)).join(', ')]] },
  ];
  if (campos.some((c) => c.local === 'extra')) blocos.push({ passo: 'extra', titulo: 'Mais informações', linhas: [] });
  // Respostas extras entram no bloco do passo onde a pergunta aparece.
  for (const c of campos) {
    const b = blocos.find((x) => x.passo === c.local);
    b?.linhas.push([c.rotulo, respostaEmTexto(d.extras[c.chave])]);
  }
  return (
    <div className="divide-y divide-slate-200 overflow-hidden rounded-2xl border border-slate-200 bg-white">
      {blocos.map((b) => (
        <div key={b.passo} className="space-y-1.5 p-4">
          <div className="flex items-center justify-between gap-2">
            <p className="font-bold text-primaria">{b.titulo}</p>
            {aoAlterar && (
              <button type="button" onClick={() => aoAlterar(b.passo)} className="flex min-h-10 items-center gap-1 rounded-xl px-3 font-semibold text-secundaria hover:bg-secundaria/5">
                <Pencil className="size-4" aria-hidden /> Alterar
              </button>
            )}
          </div>
          {b.linhas.map(([rotulo, valor]) => (
            <p key={rotulo + valor} className="whitespace-pre-line text-slate-800">
              {rotulo && <span className="text-slate-500">{rotulo}: </span>}
              {valor || '—'}
            </p>
          ))}
        </div>
      ))}
    </div>
  );
}

