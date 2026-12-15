// Menus do painel (usados no menu lateral e na tela de Perfis).
import { Activity, BarChart3, Bus, UserSearch, CalendarDays, ClipboardList, Database, FileText, FormInput, KeyRound, ListChecks, Palette, ShieldCheck, SwatchBook, Users } from 'lucide-react';
import type { Menu } from '../../shared/tipos';

export type Aba = 'resumo' | 'inscricoes' | 'consultar' | 'relatorios' | 'vans' | 'visitas' | 'eventos' | 'formulario' | 'listas' | 'identidade' | 'aparencia' | 'usuarios' | 'perfis' | 'conexao' | 'conta';

export type Grupo = 'acompanhamento' | 'configuracao' | 'acesso' | 'conta';

export const GRUPOS: { id: Grupo; rotulo: string }[] = [
  { id: 'acompanhamento', rotulo: 'Acompanhamento' },
  { id: 'configuracao', rotulo: 'Configuração' },
  { id: 'acesso', rotulo: 'Acesso' },
  { id: 'conta', rotulo: 'Conta' },
];

export const ABAS: { id: Aba; rotulo: string; descricao: string; grupo: Grupo; icone: typeof BarChart3; precisa?: Menu; usaEvento?: boolean; soAdministrador?: boolean }[] = [
  { id: 'resumo', rotulo: 'Resumo', descricao: 'Números do evento, chegadas e transporte', grupo: 'acompanhamento', icone: BarChart3, precisa: 'menu_resumo', usaEvento: true },
  { id: 'inscricoes', rotulo: 'Inscrições', descricao: 'Quem se inscreveu, por equipe e situação', grupo: 'acompanhamento', icone: ClipboardList, precisa: 'menu_inscricoes', usaEvento: true },
  { id: 'consultar', rotulo: 'Consultar inscrições', descricao: 'Escolha uma equipe e veja quem se inscreveu nela, com o pastor de cada um', grupo: 'acompanhamento', icone: UserSearch, precisa: 'menu_consultar', usaEvento: true },
  { id: 'relatorios', rotulo: 'Relatórios', descricao: 'Listas prontas dos inscritos: inscrição, listagem geral e transporte', grupo: 'acompanhamento', icone: FileText, precisa: 'menu_relatorios', usaEvento: true },
  { id: 'vans', rotulo: 'Vans', descricao: 'Organize quem vai em cada van, na ida e na volta', grupo: 'acompanhamento', icone: Bus, precisa: 'menu_vans', usaEvento: true },
  { id: 'visitas', rotulo: 'Acompanhar visitas', descricao: 'Quem está no site agora, em qual tela, e o caminho até a inscrição', grupo: 'acompanhamento', icone: Activity, precisa: 'menu_visitas' },
  { id: 'eventos', rotulo: 'Eventos', descricao: 'Datas, horários da van, avisos e abertura das inscrições', grupo: 'configuracao', icone: CalendarDays, precisa: 'menu_eventos' },
  { id: 'formulario', rotulo: 'Perguntas extras', descricao: 'Perguntas além das fixas no formulário de inscrição', grupo: 'configuracao', icone: FormInput, precisa: 'menu_formulario' },
  { id: 'listas', rotulo: 'Listas e pontos', descricao: 'Equipes, habilidades, municípios e pontos de embarque', grupo: 'configuracao', icone: ListChecks, precisa: 'menu_listas' },
  { id: 'identidade', rotulo: 'Identidade visual', descricao: 'Cores, fontes e elementos do manual da ICM: escolha o que usar e onde', grupo: 'configuracao', icone: SwatchBook, precisa: 'menu_identidade' },
  { id: 'aparencia', rotulo: 'Aparência', descricao: 'Nome, logo e textos do app e da tela inicial', grupo: 'configuracao', icone: Palette, precisa: 'menu_aparencia' },
  { id: 'usuarios', rotulo: 'Usuários', descricao: 'Quem acessa o painel, com qual perfil, e senhas provisórias', grupo: 'acesso', icone: Users, precisa: 'menu_usuarios' },
  { id: 'perfis', rotulo: 'Perfis', descricao: 'Quais menus e ações cada perfil pode usar', grupo: 'acesso', icone: ShieldCheck, precisa: 'menu_perfis' },
  { id: 'conexao', rotulo: 'Conexão', descricao: 'Ligação com a planilha do Google', grupo: 'acesso', icone: Database, soAdministrador: true },
  { id: 'conta', rotulo: 'Minha senha', descricao: 'Troque a sua senha de acesso', grupo: 'conta', icone: KeyRound },
];
