import { DEFAULT_LOCALE, SUPPORTED_LOCALES, type SupportedLocale } from "@zoonk/utils/locale";
import { LAW_LESSON_MINUTES } from "../../../requirements/course-hours";
import { LAW_IDENTITY_PREFIX } from "../../../requirements/law-identity";
import { type Requirement } from "../../../requirements/requirement-contract";

/** The last lesson of a course with a mark is its test, so none of the card's own is ever that one. */
const LAST_QUESTIONS: Requirement["name"] = {
  de: "Die letzten Fragen",
  en: "The last questions",
  es: "Las últimas preguntas",
  fr: "Les dernières questions",
  it: "Le ultime domande",
  ja: "最後の問題",
  ko: "마지막 질문",
  pl: "Ostatnie pytania",
  pt: "As últimas perguntas",
  tr: "Son sorular",
};

const COVERS_ALL: Requirement["name"] = {
  de: "Der ganze Kurs, nur mit Fragen",
  en: "The whole course, with questions only",
  es: "Todo el curso, solo con preguntas",
  fr: "Tout le cours, avec des questions seulement",
  it: "Tutto il corso, solo con domande",
  ja: "コース全体を、問題だけで",
  ko: "코스 전체를 질문으로만",
  pl: "Cały kurs, tylko w pytaniach",
  pt: "O curso inteiro, só com perguntas",
  tr: "Kursun tamamı, yalnızca sorularla",
};

export function readWords(words: Requirement["name"], language: string): string {
  const locale = SUPPORTED_LOCALES.find((known) => known === language);
  return (locale && words[locale]) ?? words.en;
}

const READ_IN_ENGLISH: ReadonlySet<string> = new Set(["EU", "GB", "US"]);

export function readTestWords(language: string): { about: string; title: string } {
  return { about: readWords(COVERS_ALL, language), title: readWords(LAST_QUESTIONS, language) };
}

/** Those of its place, and English only where people read it. A company elsewhere never asked for one. */
export function listCourseLanguages({ languages, places }: Requirement): SupportedLocale[] {
  const isInEnglish = places.some(({ country }) => READ_IN_ENGLISH.has(country));
  return [...new Set([...(isInEnglish ? [DEFAULT_LOCALE] : []), ...languages])];
}

export function getLawKey({ id }: Requirement): string {
  return `${LAW_IDENTITY_PREFIX}${id}`;
}

const LAW_POINT = "law:";

export function toLawPointKey(askId: string): string {
  return `${LAW_POINT}${askId}`;
}

export function isLawPoint({ key }: { key: string }): boolean {
  return key.startsWith(LAW_POINT);
}

export type LawLesson = {
  covers: string;
  identityKey: string;
  /** The same as `covers`, one by one. None for the questions about all of it. */
  lines: readonly string[];
  minutes: number;
  title: string;
};

/**
 * The card's own, then the questions about all of it. The lesson a mark is asked in is always the last, so a
 * real one is never without help or a second look.
 */
export function listLawLessons({
  card,
  language,
}: {
  card: Requirement;
  language: string;
}): LawLesson[] {
  const key = getLawKey(card);
  const asks = new Map(card.asks.map(({ id, words }) => [id, readWords(words, language)]));

  return [
    ...card.lessons.map(({ covers, title }, index) => {
      const lines = covers.map((id) => asks.get(id) ?? id);

      return {
        covers: lines.join(". "),
        identityKey: `${key}:${index + 1}`,
        lines,
        minutes: LAW_LESSON_MINUTES,
        title: readWords(title, language),
      };
    }),
    {
      covers: readWords(COVERS_ALL, language),
      // Its own name and not its place, so a lesson added to the card later never moves it.
      identityKey: `${key}:check`,
      lines: [],
      minutes: LAW_LESSON_MINUTES,
      title: readWords(LAST_QUESTIONS, language),
    },
  ];
}
