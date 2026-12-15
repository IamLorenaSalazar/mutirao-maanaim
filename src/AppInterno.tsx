import Painel from './admin/Painel';
import { usarPublico } from './publico';

/** Página de acesso interno da organização (link separado: /interno/). */
export default function AppInterno() {
  const { publico, carregar } = usarPublico(' • Organização');
  return <Painel publico={publico} aoMudarPublico={async () => { await carregar(); }} />;
}
