import { Carregando, TelaErro } from './components/ui';
import Voluntario from './pages/Voluntario';
import { usarPublico } from './publico';
import { iniciarRastreio } from './rastreio';
import { useEffect } from 'react';

/** Página pública de inscrição (link para divulgar). */
export default function App() {
  const { publico, erro, carregar } = usarPublico();
  useEffect(() => iniciarRastreio(), []);
  if (!publico) return erro ? <TelaErro mensagem={erro} aoTentar={carregar} /> : <Carregando />;
  return <Voluntario publico={publico} aoRecarregar={carregar} />;
}
