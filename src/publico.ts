import { useCallback, useEffect, useState } from 'react';
import { APARENCIA_PADRAO, type DadosPublicos } from '../shared/tipos';
import { chamar, guardado, mensagemDe } from './api';
import { aplicarTema } from './tema';

const CHAVE_CACHE = 'mm_publico';

/** Completa com os textos padrão o que faltar (versões antigas guardadas no aparelho). */
const completar = (d: DadosPublicos | null): DadosPublicos | null =>
  d ? { ...d, aparencia: { ...APARENCIA_PADRAO, ...d.aparencia }, campos: d.campos ?? [] } : d;

/**
 * Dados públicos (aparência, eventos, listas). Mostra a última versão salva no aparelho
 * enquanto busca a nova, para a tela nunca ficar em branco.
 */
export function usarPublico(sufixoTitulo = '') {
  const [publico, setPublico] = useState<DadosPublicos | null>(() => completar(guardado.ler<DadosPublicos>(CHAVE_CACHE)));
  const [erro, setErro] = useState('');

  /** Busca a versão mais nova. Devolve null se não conseguir (fica com a anterior). */
  const carregar = useCallback(async (): Promise<DadosPublicos | null> => {
    setErro('');
    try {
      const dados = completar(await chamar<DadosPublicos>('GET', '/publico'))!;
      setPublico(dados);
      guardado.gravar(CHAVE_CACHE, dados);
      return dados;
    } catch (e) {
      setErro(mensagemDe(e));
      return null;
    }
  }, []);

  useEffect(() => {
    carregar();
  }, [carregar]);

  useEffect(() => {
    if (publico) aplicarTema(publico.aparencia, sufixoTitulo);
  }, [publico, sufixoTitulo]);

  return { publico, erro, carregar };
}
