import { type SeedLanguageHistory } from "../types";

const A2 = 1;
const A2_PLUS = 1.5;
const B1 = 2;

const rentingCall = {
  character: { name: "Linda", place: "Queen Street", role: "proprietária" },
  characterBrief:
    "You are Linda, a friendly landlord renting a one-bedroom apartment on Queen Street, Toronto. Rent is $2,400 a month, utilities not included, deposit is first and last month's rent. The apartment is still available. You can show it on Saturday at 10am or 2pm. Speak simply and slowly.",
  hints: [
    "Is the apartment still available?",
    "How much is the deposit?",
    "Can I see it on Saturday?",
    "Are utilities included?",
  ],
  openingLine: "Hi! Are you calling about the apartment on Queen Street?",
  situation:
    "Você viu um anúncio de apartamento em Toronto e liga para a proprietária para conversar sobre o imóvel.",
  title: "Ligar para marcar uma visita",
};

const arrivingCall = {
  character: { name: "Officer Grant", place: "Toronto Pearson", role: "agente de imigração" },
  characterBrief:
    "You are a calm immigration officer at Toronto Pearson airport. Ask why the traveler is in Canada, how long they will stay and where they will live. Be polite and brief.",
  hints: ["I'm moving here to work.", "I'll stay with my wife.", "Here is my work permit."],
  openingLine: "Good morning. What brings you to Canada?",
  situation: "Você acabou de chegar em Toronto e o agente de imigração faz algumas perguntas.",
  title: "Passar pela imigração",
};

export const marcosLanguageHistory: SeedLanguageHistory = {
  conversations: [
    {
      chapter: "arriving",
      day: -9,
      feedback: {
        communication: "Você explicou por que está se mudando para o Canadá e onde vai morar.",
        corrections: [
          {
            occurrences: [{ better: "I'm moving here to work.", said: "I moving here to work." }],
            why: "Use “am” antes de “moving” para falar do que está acontecendo agora.",
          },
        ],
        kind: "call",
        pronunciation: [],
        strength: "Here is my work permit.",
      },
      kind: "checkpoint",
      level: "A2",
      minutes: 1,
      spokenSeconds: 64,
      unitEvidence: true,
    },
  ],
  levels: [
    { score: B1, skill: "reading", start: B1 },
    { score: B1, skill: "listening", start: A2 },
    { score: A2_PLUS, skill: "speaking", start: A2 },
    { score: A2_PLUS, skill: "writing", start: A2 },
  ],
  pattern: {
    content: {
      contrast: [
        { example: "Is the apartment available?", label: "is + pergunta sobre uma coisa" },
        { example: "Are utilities included?", label: "are + pergunta sobre várias" },
      ],
      drill: [
        {
          answer: "Is the kitchen",
          asked: false,
          feedback: "É uma pergunta, então o verbo vem antes de “the kitchen”.",
          id: "00000000-0000-4000-8000-0000000d1101",
          options: ["Is the kitchen", "The kitchen is"],
          sentence: "___ big?",
          translation: "A cozinha é grande?",
        },
        {
          answer: "Are pets",
          asked: false,
          feedback: "“Pets” são vários e é uma pergunta: are vem primeiro.",
          id: "00000000-0000-4000-8000-0000000d1102",
          options: ["Pets are", "Are pets"],
          sentence: "___ allowed in the building?",
          translation: "Animais são permitidos no prédio?",
        },
        {
          answer: "Is parking",
          asked: false,
          feedback: "“Parking” é uma coisa só, e o verbo abre a pergunta.",
          id: "00000000-0000-4000-8000-0000000d1103",
          options: ["Is parking", "Parking is"],
          sentence: "___ free on weekends?",
          translation: "O estacionamento é grátis nos fins de semana?",
        },
        {
          answer: "Are the windows",
          asked: false,
          feedback: "São várias janelas e é uma pergunta: are vem primeiro.",
          id: "00000000-0000-4000-8000-0000000d1104",
          options: ["The windows are", "Are the windows"],
          sentence: "___ new?",
          translation: "As janelas são novas?",
        },
        {
          answer: "is the bus stop",
          asked: false,
          feedback: "Depois de “where”, o verbo ainda vem antes de “the bus stop”.",
          id: "00000000-0000-4000-8000-0000000d1105",
          options: ["the bus stop is", "is the bus stop"],
          sentence: "Where ___?",
          translation: "Onde fica o ponto de ônibus?",
        },
      ],
      rule: "Em inglês, a pergunta começa pelo verbo: “Is the apartment…?”, não “The apartment is…?”. O português só muda a entonação.",
    },
    day: -1,
    mistakes: ["utilities-included", "still-available"],
    title: "“Is” e “are” em perguntas",
  },
  scenarios: [
    { chapter: "renting", content: rentingCall, level: "A2" },
    { chapter: "arriving", content: arrivingCall, level: "A2" },
  ],
  words: [
    { day: -26, text: "passport" },
    { day: -26, text: "visa" },
    { day: -20, text: "baggage" },
    { day: -20, text: "downtown" },
    { day: -1, text: "rent" },
    { day: -1, text: "landlord" },
    { day: -1, text: "deposit" },
    { day: -1, text: "lease" },
    { day: -1, text: "utilities" },
  ],
};
