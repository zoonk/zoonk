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
        { example: "since 2020", label: "since + quando começou" },
        { example: "for 6 years", label: "for + quanto tempo" },
      ],
      drill: [
        {
          answer: "since",
          feedback: "2019 é quando começou, então é since.",
          options: ["since", "for", "from"],
          sentence: "I've worked at the bank ___ 2019.",
        },
        {
          answer: "for",
          feedback: "Três anos é quanto tempo, então é for.",
          options: ["since", "for", "during"],
          sentence: "We've lived here ___ three years.",
        },
        {
          answer: "since",
          feedback: "Monday é quando começou: since.",
          options: ["for", "since", "ago"],
          sentence: "She's been sick ___ Monday.",
        },
        {
          answer: "for",
          feedback: "Two hours é uma duração: for.",
          options: ["since", "for", "at"],
          sentence: "I've waited ___ two hours.",
        },
        {
          answer: "since",
          feedback: "We were kids marca o começo: since.",
          options: ["since", "for", "when"],
          sentence: "I've known her ___ we were kids.",
        },
      ],
      examples: [
        {
          answer: "I live here since 2020.",
          correctAnswer: "I've lived here since 2020.",
          format: "spokenAnswer",
        },
        {
          answer: "I work at the bank since 2019.",
          correctAnswer: "I've worked at the bank since 2019.",
          format: "typedAnswer",
        },
      ],
      rule: "Começou no passado e continua? Use have + particípio. O erro vem do português: “moro aqui desde 2020”.",
    },
    day: -1,
    mistakes: [],
    title: "“Since” e “for”",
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
