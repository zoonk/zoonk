import { type CallScopeContext } from "@zoonk/ai/tasks/lessons/call-scope-context";

const RENTING_SCENARIO = {
  character: { name: "Linda", place: "Queen Street", role: "proprietária" },
  hints: ["Is it still available?", "Can I see it on Saturday?", "How much is the deposit?"],
  openingLine: "Hi! Are you calling about the apartment?",
  situation: "Você liga para a proprietária de um apartamento para marcar uma visita.",
};

/** A Brazilian's practice call: the viewing was asked for but never agreed. */
export const PT_RENTING_CALL = {
  call: {
    kind: "practice",
    level: "A2",
    minutes: 3,
    spokenSeconds: 140,
    targetLanguage: "en",
    targetRegion: null,
    title: "Ligar para marcar uma visita",
    unit: "Alugando um apartamento",
    usedHelp: false,
  },
  examTask: null,
  language: "pt",
  objectives: [
    {
      description: "Pergunte se o apartamento ainda está disponível.",
      label: "Is it available?",
      met: true,
      note: null,
    },
    {
      description: "Combine um dia e um horário para visitar o apartamento.",
      label: "Book a viewing",
      met: false,
      note: {
        better: "Saturday at ten works for me.",
        said: "Can I see it Saturday?",
        why: "Você pediu para ver o apartamento, mas não escolheu um dos horários que a Linda ofereceu.",
      },
    },
    {
      description: "Pergunte quanto é o depósito.",
      label: "Ask about the deposit",
      met: true,
      note: null,
    },
  ],
  result: {
    brainPower: 20,
    challenge: null,
    passed: true,
    stars: { everyGoal: false, withoutHelp: true },
  },
  review: {
    encouragement: "Você perguntou do depósito com clareza.",
    improve: {
      better: "Is it still available?",
      said: "It is available?",
      why: "Em perguntas com is, o verbo vem antes do sujeito.",
    },
    kind: "call",
    pronunciation: [
      {
        respelling: "a-VEI-la-bou",
        tip: "A sílaba forte é VEI; o final soa como bou, sem o l forte do português.",
        word: "available",
      },
    ],
    wentWell: ["How much is the deposit?", "Can I see it Saturday?"],
  },
  scenario: RENTING_SCENARIO,
  scope: { kind: "call" },
  version: 1,
} satisfies CallScopeContext;

/** The same call reviewed before notes were written: no note on the missed viewing. */
export const PT_RENTING_CALL_BEFORE_NOTES = {
  ...PT_RENTING_CALL,
  objectives: PT_RENTING_CALL.objectives.map((objective) => ({ ...objective, note: null })),
  review: { ...PT_RENTING_CALL.review, wentWell: ["How much is the deposit?"] },
} satisfies CallScopeContext;

/** A US learner's Spanish checkpoint call: the fix is about "ser"/"estar", the miss about the price. */
export const EN_CAFE_CHECKPOINT = {
  call: {
    kind: "checkpoint",
    level: "A2",
    minutes: 2,
    spokenSeconds: 95,
    targetLanguage: "es",
    targetRegion: null,
    title: "Order at a café",
    unit: "En la cafetería",
    usedHelp: true,
  },
  examTask: null,
  language: "en",
  objectives: [
    { description: "Order a drink.", label: "Pedir una bebida", met: true, note: null },
    { description: "Ask how much it costs.", label: "Preguntar el precio", met: false, note: null },
  ],
  result: {
    brainPower: 15,
    challenge: "boss",
    passed: false,
    stars: { everyGoal: false, withoutHelp: false },
  },
  review: {
    encouragement: "You ordered your coffee clearly.",
    improve: {
      better: "El café está muy rico.",
      said: "El café es muy rico.",
      why: "For how something tastes right now, Spanish uses estar.",
    },
    kind: "call",
    pronunciation: [],
    wentWell: ["Quiero un café con leche, por favor."],
  },
  scenario: {
    character: { name: "Marisol", place: "Café Central", role: "barista" },
    hints: ["Quiero un café, por favor.", "¿Cuánto cuesta?"],
    openingLine: "¡Buenos días! ¿Qué le sirvo?",
    situation: "You're at a café in Mexico City. Order a drink and ask how much it is.",
  },
  scope: { kind: "call" },
  version: 1,
} satisfies CallScopeContext;

/** A Brazilian's IELTS speaking mock: estimates on the band scale, grammar to work on first. */
export const PT_IELTS_MOCK_CALL = {
  call: {
    kind: "speakingMock",
    level: "B2",
    minutes: 5,
    spokenSeconds: 270,
    targetLanguage: "en",
    targetRegion: "GB",
    title: "IELTS Speaking",
    unit: null,
    usedHelp: false,
  },
  examTask: null,
  language: "pt",
  objectives: [
    { description: "Responda às perguntas sobre você.", label: "Part 1", met: true, note: null },
    { description: "Fale por dois minutos sobre o tema.", label: "Part 2", met: true, note: null },
    { description: "Discuta o tema mais a fundo.", label: "Part 3", met: true, note: null },
  ],
  result: null,
  review: {
    criteria: [
      {
        estimate: { high: 6.5, low: 6 },
        evidence: 'Você falou sem longas pausas e ligou ideias com "on the other hand".',
        name: "Fluency and Coherence",
        tip: 'Use "what I mean is" para ganhar tempo sem parar.',
      },
      {
        estimate: { high: 6, low: 5.5 },
        evidence:
          'Você disse "I am living here since 2019" e "if I would have time, I travel more".',
        name: "Grammatical Range and Accuracy",
        tip: 'Treine "I have lived here since 2019" e condicionais como "if I had more time, I would travel more".',
      },
    ],
    exam: "IELTS Speaking",
    focus: "Grammatical Range and Accuracy",
    kind: "speakingMock",
    overall: { high: 6.5, low: 6 },
    scale: { max: 9, min: 0 },
  },
  scenario: {
    character: { name: "Emma", place: "Test centre", role: "examinadora" },
    hints: [],
    openingLine: "Good afternoon. Can you tell me your full name, please?",
    situation: "Um simulado da prova oral do IELTS, em versão curta.",
  },
  scope: { kind: "call" },
  version: 1,
} satisfies CallScopeContext;

/** A Brazilian's DELE B2 task, answered by typing: the voice-only criterion has no estimate. */
export const PT_DELE_TYPED_TASK = {
  call: {
    kind: "examSpeaking",
    level: "B2",
    minutes: 7,
    spokenSeconds: 0,
    targetLanguage: "es",
    targetRegion: null,
    title: "Valorar propuestas",
    unit: null,
    usedHelp: false,
  },
  examTask: {
    card: {
      instructions: ["Lea las propuestas y valórelas durante 3 minutos."],
      photos: [],
      prompts: ["Crear más carriles bici", "Cerrar el centro a los coches"],
      summary: "Valore as propostas para melhorar o trânsito e depois converse com a examinadora.",
      table: null,
      text: null,
    },
    exam: "DELE B2",
    level: "B2",
    task: {
      brief:
        "The candidate reads proposals on a problem, gives their opinion on them, then talks with the examiner about them.",
      name: "Tarea 1: Valorar propuestas",
      role: "examiner",
    },
  },
  language: "pt",
  objectives: [
    {
      description: "Valore as propostas e converse sobre elas.",
      label: "Tarea 1",
      met: true,
      note: null,
    },
  ],
  result: null,
  review: {
    brief: false,
    criteria: [
      {
        estimate: { display: "band", high: 3, low: 2, max: 3 },
        evidence: 'Você escreveu "por un lado, los carriles bici son seguros; por otro, cuestan".',
        name: "Coherencia",
        standing: "at",
        tip: 'Feche com uma conclusão: "en resumen, yo elegiría…".',
      },
    ],
    focus: "Coherencia",
    heard: false,
    kind: "examSpeaking",
  },
  scenario: {
    character: { name: "Lucía", place: "Sala de examen", role: "examinadora" },
    hints: ["Desde mi punto de vista…", "Por un lado…"],
    openingLine: "Buenos días. Puede empezar cuando quiera.",
    situation: "A Tarea 1 do DELE B2: valorar propostas e conversar com a examinadora.",
  },
  scope: { kind: "call" },
  version: 1,
} satisfies CallScopeContext;

/** A US learner's TOEFL mock: repetition evidence quotes the examiner's sentence beside theirs. */
export const EN_TOEFL_MOCK_CALL = {
  ...PT_IELTS_MOCK_CALL,
  call: { ...PT_IELTS_MOCK_CALL.call, targetRegion: null, title: "TOEFL iBT Speaking" },
  language: "en",
  objectives: [
    {
      description: "Repeat each sentence exactly.",
      label: "Listen and Repeat",
      met: true,
      note: null,
    },
    {
      description: "Answer the four questions.",
      label: "Take an Interview",
      met: true,
      note: null,
    },
  ],
  review: {
    criteria: [
      {
        estimate: { high: 4, low: 3.5 },
        evidence:
          'The examiner said "The library closes early on Fridays during the summer" and you repeated "The library close early on Friday in summer".',
        name: "Listen and Repeat",
        tip: 'Keep every small word: "closes", "Fridays", "during the".',
      },
    ],
    exam: "TOEFL iBT Speaking",
    focus: "Listen and Repeat",
    kind: "speakingMock",
    overall: { high: 4.5, low: 4 },
    scale: { max: 6, min: 1 },
  },
  scenario: {
    ...PT_IELTS_MOCK_CALL.scenario,
    character: { name: "Sarah", place: "Test centre", role: "examiner" },
    situation: "A shorter TOEFL iBT Speaking mock.",
  },
} satisfies CallScopeContext;
