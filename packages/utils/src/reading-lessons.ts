const DEFAULT_LESSONS = 8;

/**
 * How many short lessons, of 5 to 10 signs each, teach a script's basic set. The scripts nobody
 * finishes, whose words keep bringing new characters, get one in every chapter from zero.
 */
const LESSONS_BY_SCRIPT: Record<string, number> = {
  Arab: 6,
  Armn: 5,
  Cyrl: 4,
  Ethi: 5,
  Geor: 5,
  Grek: 4,
  Hans: Infinity,
  Hant: Infinity,
  Hebr: 4,
  Jpan: Infinity,
  Kore: 5,
  Olck: 5,
  Taml: 6,
  Tibt: 5,
};

function getScript(language: string): string | undefined {
  return new Intl.Locale(language).maximize().script;
}

/**
 * Whether people who read one language meet new signs in another: Cyrillic for a reader of English,
 * never Latin letters, which readers of every language the app speaks know. A Japanese reader
 * learning Chinese does, since its characters differ in form, sound and meaning.
 */
export function hasNewScript({
  readerLanguage,
  targetLanguage,
}: {
  readerLanguage: string;
  targetLanguage: string;
}): boolean {
  const script = getScript(targetLanguage);
  return script !== undefined && script !== "Latn" && script !== getScript(readerLanguage);
}

/**
 * How many chapters of a course from zero end with a reading lesson, the first ones in course
 * order. Zero when the reader already knows the script.
 */
export function countReadingLessons(pair: {
  readerLanguage: string;
  targetLanguage: string;
}): number {
  const script = getScript(pair.targetLanguage);
  return hasNewScript(pair) && script ? (LESSONS_BY_SCRIPT[script] ?? DEFAULT_LESSONS) : 0;
}
