import { AlarmClock, BookOpen, Cake, CalendarDays, CircleCheck, Church, Hammer, HeartHandshake, ShieldCheck, Shirt, TriangleAlert, Users } from 'lucide-react';
import type { IconeRequisito } from '../../shared/inicio';

export const ICONES: Record<IconeRequisito, typeof Cake> = {
  idade: Cake,
  igreja: Church,
  escudo: ShieldCheck,
  coracao: HeartHandshake,
  pessoas: Users,
  livro: BookOpen,
  ferramenta: Hammer,
  camisa: Shirt,
  calendario: CalendarDays,
  relogio: AlarmClock,
  check: CircleCheck,
  alerta: TriangleAlert,
};

export function IconeRequisitoSvg({ icone, className }: { icone: IconeRequisito; className?: string }) {
  const I = ICONES[icone] ?? CircleCheck;
  return <I className={className} aria-hidden />;
}
