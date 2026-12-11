export const publicRoutines = [
  {
    id: 'library-breath-support',
    name: 'Apoio e fluxo de ar',
    description: 'Uma sequência gentil para conectar respiração e emissão sem tensão.',
    goal: 'Respiração',
    estimated_duration_minutes: 12,
    difficulty: 'Iniciante',
    author: 'Biblioteca PraiseApp',
    exercises: [
      { title: 'Respiração silenciosa', instructions: 'Inspire com calma e deixe o ar sair em um fluxo constante.', estimated_minutes: 3 },
      { title: 'Sibilo sustentado', instructions: 'Sustente um “sss” confortável, sem prender os ombros.', estimated_minutes: 4 },
      { title: 'Emissão em “vvv”', instructions: 'Faça pequenas notas em “vvv”, mantendo o fluxo estável.', estimated_minutes: 5 },
    ],
  },
  {
    id: 'library-gentle-warmup',
    name: 'Aquecimento com leveza',
    description: 'Prepare a voz com movimentos simples antes de cantar.',
    goal: 'Aquecimento',
    estimated_duration_minutes: 15,
    difficulty: 'Iniciante',
    author: 'Biblioteca PraiseApp',
    exercises: [
      { title: 'Alongamento e postura', instructions: 'Encontre uma postura confortável e solte a mandíbula.', estimated_minutes: 3 },
      { title: 'Trinado de lábios', instructions: 'Faça deslizes curtos em uma região confortável.', estimated_minutes: 5 },
      { title: 'Vocalize em “ma”', instructions: 'Suba e desça pequenas escalas sem forçar os agudos.', estimated_minutes: 7 },
    ],
  },
  {
    id: 'library-pitch-foundation',
    name: 'Fundamentos de afinação',
    description: 'Pratique escuta, repetição de notas e pequenas sequências melódicas.',
    goal: 'Afinação',
    estimated_duration_minutes: 18,
    difficulty: 'Intermediário',
    author: 'Biblioteca PraiseApp',
    exercises: [
      { title: 'Escuta atenta', instructions: 'Ouça uma nota de referência e reproduza com voz confortável.', estimated_minutes: 5 },
      { title: 'Notas vizinhas', instructions: 'Alterne entre duas notas próximas, mantendo a escuta ativa.', estimated_minutes: 6 },
      { title: 'Escala de cinco notas', instructions: 'Cante uma escala curta subindo e descendo lentamente.', estimated_minutes: 7 },
    ],
  },
  {
    id: 'library-vocal-agility',
    name: 'Agilidade vocal consciente',
    description: 'Desenvolva precisão em padrões curtos dentro da sua região confortável.',
    goal: 'Técnica vocal',
    estimated_duration_minutes: 20,
    difficulty: 'Avançado',
    author: 'Biblioteca PraiseApp',
    exercises: [
      { title: 'Padrão de três notas', instructions: 'Repita um padrão curto em “nu”, com ritmo tranquilo.', estimated_minutes: 6 },
      { title: 'Arpejo leve', instructions: 'Cante o arpejo sem aumentar o volume ao subir.', estimated_minutes: 7 },
      { title: 'Mudança de vogal', instructions: 'Repita o padrão alternando “u”, “o” e “a”.', estimated_minutes: 7 },
    ],
  },
  {
    id: 'library-song-phrasing',
    name: 'Fraseado e interpretação',
    description: 'Aplique respiração e intenção musical a uma canção do seu repertório.',
    goal: 'Repertório',
    estimated_duration_minutes: 25,
    difficulty: 'Intermediário',
    author: 'Biblioteca PraiseApp',
    exercises: [
      { title: 'Leitura da letra', instructions: 'Leia a letra em voz alta e marque as ideias principais.', estimated_minutes: 5 },
      { title: 'Respiração por frase', instructions: 'Planeje pontos de respiração sem interromper o sentido.', estimated_minutes: 8 },
      { title: 'Cantar com intenção', instructions: 'Cante um trecho e experimente uma intenção clara.', estimated_minutes: 12 },
    ],
  },
]

export const routineGoals = ['Aquecimento', 'Respiração', 'Afinação', 'Técnica vocal', 'Repertório']
export const routineDifficulties = ['Iniciante', 'Intermediário', 'Avançado']
export const weekdays = [
  { value: 0, short: 'D', full: 'Domingo' },
  { value: 1, short: 'S', full: 'Segunda-feira' },
  { value: 2, short: 'T', full: 'Terça-feira' },
  { value: 3, short: 'Q', full: 'Quarta-feira' },
  { value: 4, short: 'Q', full: 'Quinta-feira' },
  { value: 5, short: 'S', full: 'Sexta-feira' },
  { value: 6, short: 'S', full: 'Sábado' },
]
