// Inscrição avulsa feita pelo Administrador no painel.
// Mesmos dados do formulário público, numa tela só, sem o bloqueio de idade
// e mesmo com o evento fechado. A inscrição entra como Pendente.

import { useMemo, useState, type ReactNode } from 'react';
import { Save, X } from 'lucide-react';
import { camposDoEvento } from '../../shared/campos';
import { CHEGADAS_SEXTA, INSCRICAO_VAZIA, TIPOS_IDA, type DadosInscricao, type Inscricao } from '../../shared/tipos';
import { formatarCPF, formatarData, formatarTelefone, idadeEm, lerDataBR, lerDataISO } from '../../shared/validacao';
import { chamar, ErroApi, mensagemDe } from '../api';
import { CampoExtraEntrada } from '../components/CampoExtraEntrada';
import { Aviso, Botao, Campo, Cartao, Entrada, Selecao } from '../components/ui';
import type { ContextoPainel } from './Painel';

const Opcional = () => <span className="font-normal text-slate-500">(opcional)</span>;

function Secao({ titulo, children }: { titulo: string; children: ReactNode }) {
  return (
    <fieldset className="space-y-4 rounded-2xl border border-slate-200 p-4">
      <legend className="px-1 font-bold text-slate-900">{titulo}</legend>
      <div className="grid gap-4 sm:grid-cols-2">{children}</div>
    </fieldset>
  );
}

export function NovaInscricao({ ctx, aoCriar, aoFechar }: {
  ctx: ContextoPainel; aoCriar: (i: Inscricao) => void; aoFechar: () => void;
}) {
  const [d, setD] = useState<DadosInscricao>(INSCRICAO_VAZIA);
  const [idCliente] = useState(() => crypto.randomUUID());
  const [erros, setErros] = useState<Record<string, string>>({});
  const [erro, setErro] = useState('');
  const [salvando, setSalvando] = useState(false);
  const mudar = <K extends keyof DadosInscricao>(k: K, v: DadosInscricao[K]) => setD((x) => ({ ...x, [k]: v }));

  const evento = ctx.evento!;
  const listas = ctx.publico?.listas;
  const pontos = ctx.publico?.pontos ?? [];
  const municipiosPonto = [...new Set(pontos.map((p) => p.municipio))];
  const extras = useMemo(() => camposDoEvento(ctx.publico?.campos ?? [], evento.id), [ctx.publico, evento.id]);
  const nasc = lerDataBR(d.nascimento);
  const idade = nasc ? idadeEm(nasc, lerDataISO(evento.data) ?? new Date()) : null;

  async function salvar() {
    setSalvando(true);
    setErro('');
    setErros({});
    try {
      aoCriar(await chamar<Inscricao>('POST', '/admin/inscricoes/nova', { evento_id: evento.id, id_cliente: idCliente, dados: d }));
    } catch (e) {
      if (e instanceof ErroApi) setErros(e.campos);
      setErro(mensagemDe(e));
    } finally {
      setSalvando(false);
    }
  }

  const opcoes = (l: string[] | undefined) => (l ?? []).map((v) => <option key={v}>{v}</option>);

  return (
    <Cartao className="space-y-4 !rounded-2xl !bg-white">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold">Nova inscrição</h2>
          <p className="text-sm text-slate-600">
            Inscrição avulsa em <b>{evento.nome}</b>. Sem bloqueio de idade, dados da igreja opcionais e mesmo com o evento fechado. Entra como Pendente.
          </p>
        </div>
        <Botao variante="fantasma" aria-label="Fechar" onClick={aoFechar}><X className="size-5" aria-hidden /></Botao>
      </div>

      <Secao titulo="Dados pessoais">
        <Campo rotulo="Nome completo" erro={erros.nome} id="ni-nome">
          <Entrada id="ni-nome" value={d.nome} erro={!!erros.nome} onChange={(e) => mudar('nome', e.target.value.toUpperCase())} />
        </Campo>
        <Campo rotulo="Sexo" erro={erros.sexo} id="ni-sexo">
          <Selecao id="ni-sexo" value={d.sexo} erro={!!erros.sexo} onChange={(e) => mudar('sexo', e.target.value)}>
            <option value="">Escolha</option>
            <option value="F">Feminino</option>
            <option value="M">Masculino</option>
          </Selecao>
        </Campo>
        <Campo rotulo="CPF" erro={erros.cpf} id="ni-cpf">
          <Entrada id="ni-cpf" inputMode="numeric" value={d.cpf} erro={!!erros.cpf} placeholder="000.000.000-00" onChange={(e) => mudar('cpf', formatarCPF(e.target.value))} />
        </Campo>
        <Campo rotulo="Data de nascimento" erro={erros.nascimento} id="ni-nasc"
          ajuda={idade !== null ? `${idade} anos no dia do evento${idade < 18 ? ' (menor de idade: liberado nesta inscrição)' : ''}` : 'Dia, mês e ano. Ex.: 25/03/1990'}>
          <Entrada id="ni-nasc" inputMode="numeric" value={d.nascimento} erro={!!erros.nascimento} placeholder="DD/MM/AAAA" onChange={(e) => mudar('nascimento', formatarData(e.target.value))} />
        </Campo>
        <Campo rotulo="WhatsApp (com DDD)" erro={erros.whatsapp} id="ni-wa">
          <Entrada id="ni-wa" type="tel" value={d.whatsapp} erro={!!erros.whatsapp} placeholder="(27) 99999-9999" onChange={(e) => mudar('whatsapp', formatarTelefone(e.target.value))} />
        </Campo>
      </Secao>

      <Secao titulo="Igreja e equipe">
        <Campo rotulo="Já atua como voluntário no Maanaim neste ano?" erro={erros.voluntario} id="ni-vol">
          <Selecao id="ni-vol" value={d.voluntario} erro={!!erros.voluntario} onChange={(e) => setD((x) => ({ ...x, voluntario: e.target.value, equipe: e.target.value === 'Sim' ? x.equipe : '' }))}>
            <option value="">Escolha</option>
            <option>Sim</option>
            <option>Não</option>
          </Selecao>
        </Campo>
        {d.voluntario === 'Sim' && (
          <Campo rotulo="Equipe" erro={erros.equipe} id="ni-eq">
            <Selecao id="ni-eq" value={d.equipe} erro={!!erros.equipe} onChange={(e) => mudar('equipe', e.target.value)}>
              <option value="">Escolha</option>
              {opcoes(listas?.equipe)}
            </Selecao>
          </Campo>
        )}
        <Campo rotulo={<>Nome da igreja <Opcional /></>} erro={erros.igreja} id="ni-igr">
          <Entrada id="ni-igr" value={d.igreja} erro={!!erros.igreja} onChange={(e) => mudar('igreja', e.target.value.toUpperCase())} />
        </Campo>
        <Campo rotulo={<>Município da igreja <Opcional /></>} erro={erros.municipio_igreja} id="ni-munig">
          <Selecao id="ni-munig" value={d.municipio_igreja} erro={!!erros.municipio_igreja} onChange={(e) => mudar('municipio_igreja', e.target.value)}>
            <option value="">Escolha</option>
            {opcoes(listas?.municipio_igreja)}
          </Selecao>
        </Campo>
        <Campo rotulo={<>Nome do pastor local <Opcional /></>} erro={erros.pastor} id="ni-pas">
          <Entrada id="ni-pas" value={d.pastor} erro={!!erros.pastor} onChange={(e) => mudar('pastor', e.target.value.toUpperCase())} />
        </Campo>
        <Campo rotulo={<>Celular do pastor (com DDD) <Opcional /></>} erro={erros.celular_pastor} id="ni-celp">
          <Entrada id="ni-celp" type="tel" value={d.celular_pastor} erro={!!erros.celular_pastor} placeholder="(27) 99999-9999" onChange={(e) => mudar('celular_pastor', formatarTelefone(e.target.value))} />
        </Campo>
        <Campo rotulo={<>Função na igreja <Opcional /></>} erro={erros.funcao_igreja} id="ni-func">
          <Selecao id="ni-func" value={d.funcao_igreja} erro={!!erros.funcao_igreja} onChange={(e) => mudar('funcao_igreja', e.target.value)}>
            <option value="">Escolha</option>
            {opcoes(listas?.funcao_igreja)}
          </Selecao>
        </Campo>
      </Secao>

      <Secao titulo="Transporte">
        <Campo rotulo="Como vai chegar ao Maanaim?" erro={erros.tipo_ida} id="ni-ida">
          <Selecao id="ni-ida" value={d.tipo_ida} erro={!!erros.tipo_ida}
            onChange={(e) => setD((x) => ({ ...x, tipo_ida: e.target.value, horario_van_ida: '', municipio_embarque: '', ponto_embarque: '', chegada: '' }))}>
            <option value="">Escolha</option>
            {Object.values(TIPOS_IDA).map((t) => <option key={t}>{t}</option>)}
          </Selecao>
        </Campo>
        {d.tipo_ida === TIPOS_IDA.propriaSexta && (
          <Campo rotulo="Que horas chega na sexta-feira?" erro={erros.chegada} id="ni-cheg">
            <Selecao id="ni-cheg" value={d.chegada} erro={!!erros.chegada} onChange={(e) => mudar('chegada', e.target.value)}>
              <option value="">Escolha</option>
              {CHEGADAS_SEXTA.map((c) => <option key={c} value={c}>{c.replace('Chegarei ', '')}</option>)}
            </Selecao>
          </Campo>
        )}
        {d.tipo_ida === TIPOS_IDA.van && (
          <>
            <Campo rotulo="Horário da van" erro={erros.horario_van_ida} id="ni-hr">
              <Selecao id="ni-hr" value={d.horario_van_ida} erro={!!erros.horario_van_ida} onChange={(e) => mudar('horario_van_ida', e.target.value)}>
                <option value="">Escolha</option>
                {evento.horarios_van.map((h) => <option key={h.hora} value={h.hora}>Sexta às {h.hora}</option>)}
              </Selecao>
            </Campo>
            <Campo rotulo="Município de embarque" erro={erros.municipio_embarque} id="ni-mune">
              <Selecao id="ni-mune" value={d.municipio_embarque} erro={!!erros.municipio_embarque}
                onChange={(e) => setD((x) => ({ ...x, municipio_embarque: e.target.value, ponto_embarque: '' }))}>
                <option value="">Escolha</option>
                {opcoes(municipiosPonto)}
              </Selecao>
            </Campo>
            <Campo rotulo="Ponto de embarque" erro={erros.ponto_embarque} id="ni-ponto">
              <Selecao id="ni-ponto" value={d.ponto_embarque} erro={!!erros.ponto_embarque} disabled={!d.municipio_embarque}
                onChange={(e) => mudar('ponto_embarque', e.target.value)}>
                <option value="">{d.municipio_embarque ? 'Escolha' : 'Escolha o município antes'}</option>
                {opcoes(pontos.filter((p) => p.municipio === d.municipio_embarque).map((p) => p.nome))}
              </Selecao>
            </Campo>
          </>
        )}
        <Campo rotulo="Vai voltar de van?" erro={erros.volta_van} id="ni-volta">
          <Selecao id="ni-volta" value={d.volta_van} erro={!!erros.volta_van}
            onChange={(e) => setD((x) => ({ ...x, volta_van: e.target.value, municipio_desembarque: e.target.value === 'Sim' ? x.municipio_desembarque : '' }))}>
            <option value="">Escolha</option>
            <option>Sim</option>
            <option>Não</option>
          </Selecao>
        </Campo>
        {d.volta_van === 'Sim' && (
          <Campo rotulo="Em qual município vai descer?" erro={erros.municipio_desembarque} id="ni-mund">
            <Selecao id="ni-mund" value={d.municipio_desembarque} erro={!!erros.municipio_desembarque} onChange={(e) => mudar('municipio_desembarque', e.target.value)}>
              <option value="">Escolha</option>
              {opcoes(municipiosPonto)}
            </Selecao>
          </Campo>
        )}
      </Secao>

      <fieldset className="space-y-3 rounded-2xl border border-slate-200 p-4">
        <legend className="px-1 font-bold text-slate-900">Habilidades</legend>
        <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
          {[...(listas?.habilidade ?? []), 'Outras'].map((h) => (
            <label key={h} className="flex min-h-11 cursor-pointer items-center gap-3 rounded-xl px-2 hover:bg-slate-50">
              <input type="checkbox" className="size-5 accent-[var(--cor-primaria)]" checked={d.habilidades.includes(h)}
                onChange={() => mudar('habilidades', d.habilidades.includes(h) ? d.habilidades.filter((x) => x !== h) : [...d.habilidades, h])} />
              {h}
            </label>
          ))}
        </div>
        {erros.habilidades && <p className="text-sm font-medium text-red-700">{erros.habilidades}</p>}
        {d.habilidades.includes('Outras') && (
          <Campo rotulo="Qual outra habilidade?" erro={erros.outra_habilidade} id="ni-outra">
            <Entrada id="ni-outra" value={d.outra_habilidade} erro={!!erros.outra_habilidade} onChange={(e) => mudar('outra_habilidade', e.target.value.toUpperCase())} />
          </Campo>
        )}
      </fieldset>

      {extras.length > 0 && (
        <fieldset className="space-y-4 rounded-2xl border border-slate-200 p-4">
          <legend className="px-1 font-bold text-slate-900">Perguntas extras</legend>
          {extras.map((c) => (
            <CampoExtraEntrada key={c.chave} campo={c} valor={d.extras[c.chave]} erro={erros[c.chave]}
              aoMudar={(v) => setD((x) => ({ ...x, extras: { ...x.extras, [c.chave]: v } }))} />
          ))}
        </fieldset>
      )}

      <label className="flex cursor-pointer items-start gap-3 rounded-2xl border border-slate-200 p-4">
        <input type="checkbox" className="mt-0.5 size-5 accent-[var(--cor-primaria)]" checked={d.aceite_lgpd} onChange={(e) => mudar('aceite_lgpd', e.target.checked)} />
        <span>
          <span className="font-semibold">A pessoa concorda com o uso dos dados para a organização do mutirão.</span>
          {erros.aceite_lgpd && <span className="block text-sm font-medium text-red-700">{erros.aceite_lgpd}</span>}
        </span>
      </label>

      {erro && <Aviso tipo="erro">{erro}</Aviso>}
      <div className="flex flex-col gap-2 sm:flex-row">
        <Botao onClick={salvar} carregando={salvando}><Save className="size-4" aria-hidden /> Salvar inscrição</Botao>
        <Botao variante="fantasma" onClick={aoFechar} disabled={salvando}>Cancelar</Botao>
      </div>
    </Cartao>
  );
}
