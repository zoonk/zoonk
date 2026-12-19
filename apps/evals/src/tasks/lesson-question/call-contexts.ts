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
  },
  examTask: null,
  language: "pt",
  result: { brainPower: 20, challenge: null },
  review: {
    communication: "Você perguntou do depósito com clareza.",
    corrections: [
      {
        occurrences: [{ better: "Is it still available?", said: "It is available?" }],
        why: "Em perguntas com is, o verbo vem antes do sujeito.",
      },
    ],
    kind: "call",
    pronunciation: [
      {
        heard: "a valuable",
        respelling: "a-VEI-la-bou",
        tip: "A sílaba forte é VEI; o final soa como bou, sem o l forte do português.",
        word: "available",
      },
    ],
    strength: "How much is the deposit?",
  },
  scenario: RENTING_SCENARIO,
  scope: { kind: "call" },
  version: 1,
} satisfies CallScopeContext;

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
  },
  examTask: null,
  language: "en",
  result: { brainPower: 20, challenge: "boss" },
  review: {
    communication: "You ordered your coffee clearly.",
    corrections: [
      {
        occurrences: [{ better: "El café está muy rico.", said: "El café es muy rico." }],
        why: "For how something tastes right now, Spanish uses estar.",
      },
    ],
    kind: "call",
    pronunciation: [],
    strength: "Quiero un café con leche, por favor.",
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
  },
  examTask: null,
  language: "pt",
  objectives: [
    { description: "Responda às perguntas sobre você.", label: "Part 1", met: true },
    { description: "Fale por dois minutos sobre o tema.", label: "Part 2", met: true },
    { description: "Discuta o tema mais a fundo.", label: "Part 3", met: true },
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
    { description: "Valore as propostas e converse sobre elas.", label: "Tarea 1", met: true },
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
    { description: "Repeat each sentence exactly.", label: "Listen and Repeat", met: true },
    { description: "Answer the four questions.", label: "Take an Interview", met: true },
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
