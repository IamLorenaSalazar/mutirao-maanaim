import { useCallback, useEffect, useRef, useState } from 'react';
import type { Inscricao } from '../../shared/tipos';
import { chamar, mensagemDe } from '../api';

/** Busca as inscrições do evento e atualiza sozinho a cada 30 segundos. */
export function usarInscricoes(eventoId: string | undefined, atualizarSozinho = true) {
  const [lista, setLista] = useState<Inscricao[] | null>(null);
  const [erro, setErro] = useState('');
  const [atualizadoEm, setAtualizadoEm] = useState<Date | null>(null);
  const [carregando, setCarregando] = useState(false);
  const pedido = useRef(0);

  const carregar = useCallback(async () => {
    if (!eventoId) return;
    const meu = ++pedido.current;
    setCarregando(true);
    try {
      const dados = await chamar<Inscricao[]>('GET', `/admin/inscricoes?evento_id=${encodeURIComponent(eventoId)}`);
      if (meu !== pedido.current) return;
      setLista(dados);
      setErro('');
      setAtualizadoEm(new Date());
    } catch (e) {
      if (meu === pedido.current) setErro(mensagemDe(e));
    } finally {
      if (meu === pedido.current) setCarregando(false);
    }
  }, [eventoId]);

  useEffect(() => {
    setLista(null);
    carregar();
    if (!atualizarSozinho) return;
    const t = setInterval(() => {
      if (document.visibilityState === 'visible') carregar();
    }, 30_000);
    return () => clearInterval(t);
  }, [carregar, atualizarSozinho]);

  return { lista, setLista, erro, carregar, carregando, atualizadoEm };
}

export const ativas = (l: Inscricao[]) => l.filter((i) => i.status !== 'Cancelada' && i.status !== 'Recusada');

export const horaCurta = (d: Date | null) => (d ? d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }) : '');

/** Baixa um arquivo .xlsx com uma ou mais abas. */
export async function baixarExcel(
  nomeArquivo: string,
  /** `destaques`: índices das linhas pintadas de amarelo. */
  abas: { nome: string; cabecalho: string[]; linhas: (string | number)[][]; destaques?: number[] }[],
) {
  const { default: escreverExcel } = await import('write-excel-file/browser');
  const negrito = { fontWeight: 'bold' as const, backgroundColor: '#E8EAF6' };
  const folhas = abas.map((a) => ({
    sheet: a.nome.slice(0, 31).replace(/[\/?*[\]:]/g, '-'),
    data: [
      a.cabecalho.map((c) => ({ value: c, ...negrito })),
      ...a.linhas.map((l, n) => {
        const amarelo = a.destaques?.includes(n) ? { backgroundColor: '#FEF08A' } : {};
        return l.map((v) => ({ value: v === '' ? null : v, ...amarelo }));
      }),
    ],
    columns: a.cabecalho.map((c, i) => ({
      width: Math.min(45, Math.max(10, c.length + 2, ...a.linhas.map((l) => String(l[i] ?? '').length + 2))),
    })),
  }));
  await (escreverExcel as any)(folhas).toFile(nomeArquivo);
}
