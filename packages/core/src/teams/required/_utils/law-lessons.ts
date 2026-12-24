import { DEFAULT_LOCALE, type SupportedLocale } from "@zoonk/utils/locale";
import { type Requirement } from "../../../requirements/requirement-contract";

const LESSON_MINUTES = 5;

/** The last lesson of a course with a mark is its test, so none of the card's own is ever that one. */
const LAST_QUESTIONS: Requirement["name"] = {
  de: "Die letzten Fragen",
  en: "The last questions",
  es: "Las últimas preguntas",
  fr: "Les dernières questions",
  it: "Le ultime domande",
  pl: "Ostatnie pytania",
  pt: "As últimas perguntas",
};

/** What the test's own page and whoever writes it are told it's about. */
const COVERS_ALL: Requirement["name"] = {
  de: "Der ganze Kurs, nur mit Fragen",
  en: "The whole course, with questions only",
  es: "Todo el curso, solo con preguntas",
  fr: "Tout le cours, avec des questions seulement",
  it: "Tutto il corso, solo con domande",
  pl: "Cały kurs, tylko w pytaniach",
  pt: "O curso inteiro, só com perguntas",
};

export function readWords(words: Requirement["name"], language: SupportedLocale): string {
  return words[language] ?? words.en;
}

/** Enough in each lesson for the most hours the law asks of anybody. */
function getLessonMinutes({ lessons, time }: Requirement): number {
  const most = Math.max(
    0,
    ...time.minimum.map(({ minutes }) => (minutes === "companySets" ? 0 : minutes)),
  );

  return Math.max(LESSON_MINUTES, Math.ceil(most / lessons.length));
}

/** Those of its place, and always ours. */
export function listCourseLanguages({ languages }: Requirement): SupportedLocale[] {
  return [...new Set([DEFAULT_LOCALE, ...languages])];
}

/** What tells a card's course and its lessons apart from any other's. */
export function getLawKey({ id }: Requirement): string {
  return `teams-law:${id}`;
}

const LAW_POINT = "law:";

/** Names a line of a card among the points of a company's own copy. */
export function toLawPointKey(askId: string): string {
  return `${LAW_POINT}${askId}`;
}

/** Whether a point is something a law asks, and not something a document says. */
export function isLawPoint({ key }: { key: string }): boolean {
  return key.startsWith(LAW_POINT);
}

export type LawLesson = { covers: string; identityKey: string; minutes: number; title: string };

/**
 * The lessons of a law's course in one language: the card's own, then the questions about all of it. The lesson a
 * mark is asked in is always the last, so a real one is never without help or a second look.
 */
export function listLawLessons({
  card,
  language,
}: {
  card: Requirement;
  language: SupportedLocale;
}): LawLesson[] {
  const key = getLawKey(card);
  const asks = new Map(card.asks.map(({ id, words }) => [id, readWords(words, language)]));

  return [
    ...card.lessons.map(({ covers, title }, index) => ({
      covers: covers.map((id) => asks.get(id) ?? id).join(". "),
      identityKey: `${key}:${index + 1}`,
      minutes: getLessonMinutes(card),
      title: readWords(title, language),
    })),
    {
      covers: readWords(COVERS_ALL, language),
      // Its own name and not its place, so a lesson added to the card later never moves it.
      identityKey: `${key}:check`,
      minutes: LESSON_MINUTES,
      title: readWords(LAST_QUESTIONS, language),
    },
  ];
}
