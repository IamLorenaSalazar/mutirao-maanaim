import type { CampoExtra, ValorExtra } from '../../shared/campos';
import { formatarData, formatarTelefone } from '../../shared/validacao';
import { AreaTexto, Campo, Entrada, Escolha, Selecao } from './ui';

/** Desenha uma pergunta extra no formato certo para o tipo escolhido no painel. */
export function CampoExtraEntrada({
  campo, valor, aoMudar, erro,
}: { campo: CampoExtra; valor: ValorExtra | undefined; aoMudar: (v: ValorExtra) => void; erro?: string }) {
  const id = `extra-${campo.chave}`;
  const texto = Array.isArray(valor) ? '' : valor ?? '';
  const lista = Array.isArray(valor) ? valor : [];
  const rotulo = (
    <>
      {campo.rotulo}
      {!campo.obrigatorio && <span className="font-normal text-slate-500"> (opcional)</span>}
    </>
  );

  let entrada;
  switch (campo.tipo) {
    case 'texto_longo':
      entrada = <AreaTexto id={id} value={texto} erro={!!erro} maxLength={1000} onChange={(e) => aoMudar(e.target.value)} />;
      break;
    case 'numero':
      entrada = <Entrada id={id} inputMode="decimal" value={texto} erro={!!erro} onChange={(e) => aoMudar(e.target.value.replace(/[^\d.,-]/g, ''))} />;
      break;
    case 'data':
      entrada = <Entrada id={id} inputMode="numeric" placeholder="DD/MM/AAAA" value={texto} erro={!!erro} onChange={(e) => aoMudar(formatarData(e.target.value))} />;
      break;
    case 'telefone':
      entrada = <Entrada id={id} type="tel" inputMode="tel" placeholder="(27) 99999-9999" value={texto} erro={!!erro} onChange={(e) => aoMudar(formatarTelefone(e.target.value))} />;
      break;
    case 'sim_nao':
      entrada = (
        <Escolha colunas={2} valor={texto} erro={!!erro} aoMudar={(v) => aoMudar(v)}
          opcoes={[{ valor: 'Sim', rotulo: 'Sim' }, { valor: 'Não', rotulo: 'Não' }]} />
      );
      break;
    case 'escolha':
      // Muitas opções viram lista suspensa; poucas viram cartões grandes.
      entrada =
        campo.opcoes.length > 6 ? (
          <Selecao id={id} value={texto} erro={!!erro} onChange={(e) => aoMudar(e.target.value)}>
            <option value="">Toque para escolher</option>
            {campo.opcoes.map((o) => <option key={o}>{o}</option>)}
          </Selecao>
        ) : (
          <Escolha colunas={campo.opcoes.length > 3 ? 2 : 1} valor={texto} erro={!!erro} aoMudar={(v) => aoMudar(v)}
            opcoes={campo.opcoes.map((o) => ({ valor: o, rotulo: o }))} />
        );
      break;
    case 'multipla':
      entrada = (
        <Escolha multipla colunas={2} valor={lista} erro={!!erro}
          aoMudar={(v) => aoMudar(lista.includes(v) ? lista.filter((x) => x !== v) : [...lista, v])}
          opcoes={campo.opcoes.map((o) => ({ valor: o, rotulo: o }))} />
      );
      break;
    default:
      entrada = <Entrada id={id} className="uppercase" value={texto} erro={!!erro} maxLength={200} onChange={(e) => aoMudar(e.target.value.toUpperCase())} />;
  }

  const usaRotuloDeCampo = !['sim_nao', 'escolha', 'multipla'].includes(campo.tipo) || (campo.tipo === 'escolha' && campo.opcoes.length > 6);
  return (
    <Campo
      rotulo={rotulo}
      id={usaRotuloDeCampo ? id : undefined}
      erro={erro}
      ajuda={[campo.ajuda, campo.tipo === 'multipla' ? 'Pode marcar mais de uma.' : ''].filter(Boolean).join(' ') || undefined}
    >
      {entrada}
    </Campo>
  );
}

/** Texto da resposta para mostrar em resumos. */
export const respostaEmTexto = (v: ValorExtra | undefined) => (Array.isArray(v) ? v.join(', ') : v ?? '');
