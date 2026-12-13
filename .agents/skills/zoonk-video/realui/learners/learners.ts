// The sample learners the stage shows, one per goal and language. Every word and number mirrors what the
// running app showed for that learner (a seeded persona or a copy of one), so a post never says what
// the product doesn't. Add a learner by capturing the screens first, then copying what they show.
import { type Lang } from "../story";

/** A chapter of the path and about how many lessons it holds. */
type Chapter = { title: string; lessons: number };

type Phase = { name: string; milestone: string; chapters: Chapter[] };

/** An exam subject as the notice lists it, with the notice's own topics. */
type Subject = { name: string; shortName: string; topics: string[]; questions: number | null };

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
  /** The chapter the first set finishes, when its last lessons are all in the set (two at most). */
  finishesChapter: { title: string; lessons: number } | null;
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
  // The phases and lessons are the captured onboarding's; its chapters weren't captured, so they're
  // named for the lessons they hold, and their sizes cut the sets the way core does (sets/_utils/cut-set.ts).
  phases: [
    {
      name: "Making a first connection",
      milestone: "Handle simple introductions and immediate everyday needs.",
      chapters: [
        { title: "Greetings and introductions", lessons: 3 },
        { title: "Asking to repeat and spell", lessons: 2 },
        { title: "Numbers, days and times", lessons: 4 },
        { title: "Getting around Madrid", lessons: 4 },
      ],
    },
    {
      name: "Getting by independently",
      milestone: "Manage familiar daily situations and exchange simple personal information.",
      chapters: [
        { title: "Renting a flat", lessons: 4 },
        { title: "Shopping and paying", lessons: 4 },
        { title: "Opening a bank account", lessons: 3 },
        { title: "Your first week at work", lessons: 4 },
      ],
    },
    {
      name: "Joining the conversation",
      milestone:
        "Navigate less predictable situations and sustain conversations about familiar topics.",
      chapters: [
        { title: "Making plans with friends", lessons: 4 },
        { title: "At the doctor", lessons: 4 },
        { title: "Talking about your past", lessons: 5 },
      ],
    },
    {
      name: "Taking part with confidence",
      milestone: "Communicate with detail and flexibility across a range of everyday situations.",
      chapters: [
        { title: "Telling a story", lessons: 4 },
        { title: "Giving your opinion", lessons: 4 },
        { title: "Sorting out a problem", lessons: 4 },
      ],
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
  // A set is named by its lessons' chapter. The next chapter has two lessons, so the next set takes
  // the one after them too and keeps the first lesson's chapter as its name.
  set: "Greetings and introductions",
  finishesChapter: null,
  following: { lessons: 3, title: "Asking to repeat and spell" },
};

/**
 * Ana's ENEM 2027 goal ("Quero passar no Enem em novembro e entrar em Medicina na USP."), from the
 * seeded Ana persona. Subjects and topics are the seeded ENEM notice's (enem-blueprint.ts).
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
      topics: [
        "Estudo do texto: as sequências discursivas e os gêneros textuais no sistema de comunicação e informação",
        "Estudo das práticas corporais: a linguagem corporal como integradora social e formadora de identidade",
        "Produção e recepção de textos artísticos: interpretação e representação do mundo para o fortalecimento dos processos de identidade e cidadania",
        "Estudo do texto literário: relações entre produção literária e processo social, concepções artísticas, procedimentos de construção e recepção de textos",
        "Estudo dos aspectos linguísticos em diferentes textos: recursos expressivos da língua, procedimentos de construção e recepção de textos",
        "Estudo do texto argumentativo, seus gêneros e recursos linguísticos: argumentação: tipo, gêneros e usos em língua portuguesa",
        "Estudo dos aspectos linguísticos da língua portuguesa: usos da língua: norma culta e variação linguística",
        "Estudo dos gêneros digitais: tecnologia da comunicação e informação: impacto e função social",
      ],
      questions: 45,
    },
    {
      name: "Língua Inglesa",
      shortName: "Inglês",
      topics: [
        "Vocábulos e expressões de textos em inglês e seu tema",
        "O inglês como meio de acesso a informações, tecnologias e culturas",
        "Textos em inglês: estruturas linguísticas, sua função e seu uso social",
        "Produção cultural em inglês como representação da diversidade cultural e linguística",
      ],
      questions: null,
    },
    {
      name: "Ciências Humanas e suas Tecnologias",
      shortName: "Ciências Humanas",
      topics: [
        "Diversidade cultural, conflitos e vida em sociedade",
        "Formas de organização social, movimentos sociais, pensamento político e ação do Estado",
        "Características e transformações das estruturas produtivas",
        "Os domínios naturais e a relação do ser humano com o ambiente",
        "Representação espacial",
      ],
      questions: 45,
    },
    {
      name: "Ciências da Natureza e suas Tecnologias",
      shortName: "Ciências da Natureza",
      topics: [
        "Conhecimentos básicos e fundamentais",
        "O movimento, o equilíbrio e a descoberta de leis físicas",
        "Energia, trabalho e potência",
        "A Mecânica e o funcionamento do Universo",
        "Fenômenos Elétricos e Magnéticos",
        "Oscilações, ondas, óptica e radiação",
        "O calor e os fenômenos térmicos",
        "Transformações Químicas",
        "Representação das transformações químicas",
        "Materiais, suas propriedades e usos",
        "Água",
        "Transformações Químicas e Energia",
        "Dinâmica das Transformações Químicas",
        "Transformação Química e Equilíbrio",
        "Compostos de Carbono",
        "Relações da Química com as Tecnologias, a Sociedade e o Meio Ambiente",
        "Energias Químicas no Cotidiano",
        "Moléculas, células e tecidos",
        "Hereditariedade e diversidade da vida",
        "Identidade dos seres vivos",
        "Ecologia e ciências ambientais",
        "Origem e evolução da vida",
        "Qualidade de vida das populações humanas",
      ],
      questions: 45,
    },
    {
      name: "Matemática e suas Tecnologias",
      shortName: "Matemática",
      topics: [
        "Conhecimentos numéricos",
        "Conhecimentos geométricos",
        "Conhecimentos de estatística e probabilidade",
        "Conhecimentos algébricos",
        "Conhecimentos algébricos/geométricos",
      ],
      questions: 45,
    },
    {
      name: "Redação",
      shortName: "Redação",
      topics: ["Texto dissertativo-argumentativo a partir de uma situação-problema"],
      questions: null,
    },
  ],
  choice: { group: "Língua Estrangeira", options: ["Inglês", "Espanhol"], picked: "Inglês" },
  lessons: [
    { title: "Porcentagem e descontos", minutes: 5 },
    { title: "Aumento seguido de desconto", minutes: 5 },
    { title: "Ênfase visual em anúncios", minutes: 3 },
    { title: "Mapas temáticos e legendas", minutes: 4 },
    { title: "Gráficos combinados em painéis", minutes: 3 },
    { title: "Amplitude e comprimento de onda", minutes: 5 },
  ],
  // Lessons, minutes and chapters are the seeded library's: "Porcentagem" holds the first two, and
  // "Painéis visuais e representações de ondas" the third and the next set's three. The set spans
  // two areas, so it keeps its first lesson's chapter as its name and finishes "Porcentagem".
  set: "Porcentagem",
  finishesChapter: { title: "Porcentagem", lessons: 2 },
  following: { lessons: 3, title: "Painéis visuais e representações de ondas" },
};

export const LEARNERS = { ana, madrid };

export type LearnerId = keyof typeof LEARNERS;

export function getLearner(id: string | null): SampleLearner {
  const learner = id && id in LEARNERS ? LEARNERS[id as LearnerId] : null;
  if (!learner) throw new Error(`No sample learner "${id}": ${Object.keys(LEARNERS).join(", ")}`);
  return learner;
}
