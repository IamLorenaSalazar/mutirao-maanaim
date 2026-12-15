// Listas usadas na primeira execução (copiadas do formulário original).
// Depois disso, tudo é editado pelo painel.

export const LISTAS_INICIAIS = {
  equipe: [
    'ACESSIBILIDADE', 'ÁGUA', 'AUTOMAÇÃO', 'BOMBEIROS', 'CANTINA (CENTRAL)', 'CANTINA (CREPE)',
    'CANTINA (FAZENDINHA)', 'CANTINA (HAMBURGUERIA)', 'CANTINA (PASTEL)', 'CANTINA (QUEIJO)',
    'CANTINA (SALGADOS)', 'COLETA SELETIVA', 'COPA GERAL', 'COPA PASTORES', 'COPA PROFESSORES',
    'COPAMES', 'COZINHA', 'ELÉTRICA', 'FARMÁCIA', 'FOTOS', 'HL/APOIO', 'INSCRIÇÃO', 'LIBRAS',
    'LIVRARIA', 'LOUVOR', 'MEIO AMBIENTE', 'MONITORAS', 'MUSEU', 'ODONTO', 'PROJEÇÃO/GRAVAÇÃO',
    'RÁDIO E TV MAANAIM', 'SEGURANÇA DO TRABALHO', 'SEGURANÇA DE TRÂNSITO', 'SOM', 'TELECOM',
    'TESOURARIA', 'UNIDADE MÉDICA',
  ],
  habilidade: [
    'Serviços Gerais', 'Eletricista', 'Pedreiro', 'Carpinteiro', 'Jardinagem', 'Serralheiro',
    'Vidraceiro', 'Bombeiro Hidráulico', 'Marceneiro',
  ],
  funcao_igreja: [
    'UNGIDO', 'DIÁCONO', 'OBREIRO', 'GP. LOUVOR', 'GP. INTERCESSÃO', 'INSTRUMENTISTA',
    'PROFESSOR(A): CIAS', 'PROFESSOR(A): JOVENS', 'SERVAS DE FRENTE', 'MEMBRO',
  ],
  municipio_igreja: [
    'AFONSO CLÁUDIO', 'ALFREDO CHAVES', 'BREJETUBA', 'CARIACICA', 'CASTELO', 'CONCEIÇÃO DO CASTELO',
    'DOMINGOS MARTINS', 'FUNDÃO', 'GUARAPARI', 'LARANJA DA TERRA', 'MARECHAL FLORIANO', 'SERRA',
    'VARGEM ALTA', 'VENDA NOVA DO IMIGRANTE', 'VIANA', 'VILA VELHA', 'VITÓRIA',
  ],
  regiao: ['Grande Vitória'],
};

const P: Record<string, string[]> = {
  CARIACICA: ['Águia Branca (Garagem Vila Capixaba)', 'Estação Ferroviária Pedro Nolasco', 'Terminal de Itacibá'],
  SERRA: ['Terminal de Carapina', 'Terminal de Laranjeiras (em frente ao ponto de táxi)'],
  VIANA: ['Extrabom (Entrada de Marcílio de Noronha)', 'Viana Sede (ponto de ônibus BR-262)'],
  'VILA VELHA': [
    'Alvomac Material de Construção (Av. Carlos Lindenberg)',
    'Praça de Vila Velha (Parque Urbano Duque de Caxias)',
    'Terminal de Itaparica', 'Terminal de São Torquato', 'Terminal do Ibes',
  ],
  VITÓRIA: [
    'Bairro de Fátima', 'Parque Moscoso (Centro)', 'Pracinha de Goiabeiras', 'Quartel de Maruípe',
    'SEDU (Av. Cezar Hilal)', 'UFES',
  ],
};

export const PONTOS_INICIAIS = Object.entries(P).flatMap(([municipio, nomes]) =>
  nomes.map((nome) => ({ municipio, nome })),
);
