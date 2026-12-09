// The sample learners the stage shows, one per goal and language. Every word and number mirrors what the
// running app showed for that learner (a seeded persona or a copy of one), so a post never says what
// the product doesn't. Add a learner by capturing the screens first, then copying what they show.
import { type Lang } from "../story";

type Phase = { name: string; milestone: string };

/** An exam subject as the notice lists it: its topics are the notice's, so their count is too. */
type Subject = { name: string; shortName: string; topics: number; questions: number | null };

type Lesson = { title: string; minutes: number };

export type SampleLearner = {
  lang: Lang;
  goalId: string;
  planId: string;
  goal: {
    kind: "exam" | "language";
    /** What the learner typed after the box's own "I want to". */
    text: string;
    title: string;
    displayName: string;
    /** An exam's date, a fact about the exam; null for every other goal. */
    examDate: string | null;
    targetLanguage: string | null;
    targetRegion: string | null;
    languageFlag: string | null;
  };
  /** A language goal's path; an exam's plan shows its subjects instead. */
  phases: Phase[];
  subjects: Subject[];
  /** An exam option the learner picked, such as ENEM's foreign language. */
  choice: { group: string; options: string[]; picked: string } | null;
  /** The path's first lessons, in order; the first three are the first set. */
  lessons: Lesson[];
  /** The first set's name: what its lessons share, else its first lesson's chapter. */
  set: string;
  /** The next set's name and size, the muted row under the first set. */
  following: { lessons: number; title: string } | null;
};

/** "I want to speak Spanish before I move to Madrid in June.", the onboarded Madrid learner. */
const madrid: SampleLearner = {
  lang: "en",
  goalId: "8f0c2a4e-3b1d-4c6e-9a57-2d1f0b7e6c31",
  planId: "5a7d9e21-6c4b-4f08-8e13-9b2c4d6f7a80",
  goal: {
    kind: "language",
    text: "speak Spanish before I move to Madrid in June.",
    title: "Speak Spanish before moving to Madrid",
    displayName: "Spanish",
    examDate: null,
    targetLanguage: "es",
    targetRegion: "ES",
    languageFlag: "es",
  },
  // The captured first phase ends "in Mexican Spanish", a variety the Madrid goal doesn't ask for.
  phases: [
    {
      name: "Making a first connection",
      milestone: "Handle simple introductions and immediate everyday needs.",
    },
    {
      name: "Getting by independently",
      milestone: "Manage familiar daily situations and exchange simple personal information.",
    },
    {
      name: "Joining the conversation",
      milestone:
        "Navigate less predictable situations and sustain conversations about familiar topics.",
    },
    {
      name: "Taking part with confidence",
      milestone: "Communicate with detail and flexibility across a range of everyday situations.",
    },
  ],
  subjects: [],
  choice: null,
  lessons: [
    { title: "Spanish greetings and farewells", minutes: 3 },
    { title: "Tú and usted", minutes: 3 },
    { title: "Spanish vowel sounds", minutes: 3 },
    { title: "Requests for repetition and slower speech", minutes: 3 },
    { title: "Spelling and meaning questions", minutes: 3 },
  ],
  set: "Making a first connection",
  following: { lessons: 2, title: "Asking to repeat and spell" },
};

/**
 * Ana's ENEM 2027 goal ("Quero passar no Enem em novembro e entrar em Medicina na USP."), from the
 * seeded Ana persona. Subjects and topic counts are the seeded ENEM notice's (enem-blueprint.ts).
 */
const ana: SampleLearner = {
  lang: "pt",
  goalId: "c4a1e7d2-5b3f-4e86-a9d0-1f2b3c4d5e6f",
  planId: "d5b2f8e3-6c4a-4f97-b0e1-2a3b4c5d6e7f",
  goal: {
    kind: "exam",
    text: "passar no Enem em novembro e entrar em Medicina na USP.",
    title: "ENEM 2027",
    displayName: "ENEM 2027",
    examDate: "2027-11-14",
    targetLanguage: null,
    targetRegion: null,
    languageFlag: null,
  },
  phases: [],
  subjects: [
    {
      name: "Linguagens, Códigos e suas Tecnologias",
      shortName: "Linguagens",
      topics: 8,
      questions: 45,
    },
    { name: "Língua Inglesa", shortName: "Inglês", topics: 4, questions: null },
    {
      name: "Ciências Humanas e suas Tecnologias",
      shortName: "Ciências Humanas",
      topics: 5,
      questions: 45,
    },
    {
      name: "Ciências da Natureza e suas Tecnologias",
      shortName: "Ciências da Natureza",
      topics: 23,
      questions: 45,
    },
    { name: "Matemática e suas Tecnologias", shortName: "Matemática", topics: 5, questions: 45 },
    { name: "Redação", shortName: "Redação", topics: 1, questions: null },
  ],
  choice: { group: "Língua Estrangeira", options: ["Inglês", "Espanhol"], picked: "Inglês" },
  lessons: [
    { title: "Porcentagem e descontos", minutes: 5 },
    { title: "Aumento seguido de desconto", minutes: 5 },
    { title: "Ênfase visual em anúncios", minutes: 3 },
    { title: "Mapas temáticos e legendas", minutes: 4 },
    { title: "Gráficos combinados em painéis", minutes: 3 },
  ],
  set: "Porcentagem",
  following: { lessons: 3, title: "Leitura de mapas e gráficos" },
};

export const LEARNERS = { ana, madrid };

export type LearnerId = keyof typeof LEARNERS;

export function getLearner(id: string | null): SampleLearner {
  const learner = id && id in LEARNERS ? LEARNERS[id as LearnerId] : null;
  if (!learner) throw new Error(`No sample learner "${id}": ${Object.keys(LEARNERS).join(", ")}`);
  return learner;
}
