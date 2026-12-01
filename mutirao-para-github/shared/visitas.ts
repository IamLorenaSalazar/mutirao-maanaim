// Acompanhamento de visitas do site de inscrição. Sem dados pessoais: só um código aleatório por aba.

export const TIPOS_VISITA = ['visita', 'tela', 'ativo', 'envio_ok', 'envio_erro', 'espera'] as const;
export type TipoVisita = (typeof TIPOS_VISITA)[number];

/** Telas do site, na ordem do caminho da pessoa. */
export const TELAS_VISITA: Record<string, string> = {
  inicio: 'Tela inicial',
  cpf: 'CPF',
  nascimento: 'Data de nascimento',
  dados: 'Passo: seus dados',
  voluntariado: 'Passo: voluntariado',
  igreja: 'Passo: igreja',
  ida: 'Passo: ida',
  volta: 'Passo: volta',
  habilidades: 'Passo: habilidades',
  extra: 'Passo: mais informações',
  conferir: 'Conferir e enviar',
  status: 'Minha inscrição',
  outras: 'Outras telas',
};
export const ORDEM_TELAS = Object.keys(TELAS_VISITA);

export interface EventoVisita {
  s: string; // código aleatório da aba
  tipo: TipoVisita;
  tela?: string;
  dispositivo?: 'celular' | 'tablet' | 'computador';
  origem?: string; // whatsapp, instagram, facebook, google, direto, outro
  detalhe?: string; // ex.: código do erro
}

export interface ResumoVisitas {
  dia: string;
  agora: { online: number; porTela: [string, number][]; porDispositivo: [string, number][] };
  dia_total: {
    visitantes: number;
    chegaramCpf: number;
    comecaramFormulario: number;
    chegaramConferir: number;
    enviaram: number;
    envios: number;
    erros: number;
    esperas: number;
  };
  desistencias: [string, number][];
  porMinuto: { minuto: string; visitas: number; envios: number }[];
  porHora: { hora: string; visitas: number; envios: number }[];
  origens: [string, number][];
  dispositivos: [string, number][];
  atualizado_em: string;
}
