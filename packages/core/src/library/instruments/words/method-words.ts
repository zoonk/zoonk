import { type SupportedLocale } from "@zoonk/utils/locale";
import { type InstrumentFamily, type MethodWords } from "../contract";
import { instruments } from "../find-instrument";
import { type LessonKey } from "../method/lesson-keys";
import { methodOf } from "../method/method-of";
import { en } from "./en";
import { type LanguageWords } from "./language-words";

const languages: Partial<Record<SupportedLocale, LanguageWords>> = { en };

function familyLessons(family: InstrumentFamily): LessonKey[] {
  const keys = instruments
    .filter((instrument) => instrument.family === family)
    .flatMap(({ id }) => methodOf(id).map((lesson) => lesson.key));

  return [...new Set(keys)];
}

function familyWords(words: LanguageWords, family: InstrumentFamily) {
  const { lessons, prompt } = words.families[family];

  return Object.fromEntries(
    familyLessons(family).map((key) => [
      key,
      { body: null, newThing: null, prompt, ...words.lessons[key], ...lessons[key] },
    ]),
  );
}

/** Everything a path says in one language: a family has words for each lesson one of its instruments teaches. */
export function methodWords(language: SupportedLocale): MethodWords {
  const { chapters, families, instruments: names, lessons, tunes } = languages[language] ?? en;
  const words = { chapters, families, instruments: names, lessons, tunes };

  return {
    chapters,
    instruments: names,
    lessons: {
      bowed: familyWords(words, "bowed"),
      brass: familyWords(words, "brass"),
      frets: familyWords(words, "frets"),
      keys: familyWords(words, "keys"),
      voice: familyWords(words, "voice"),
      woodwind: familyWords(words, "woodwind"),
    },
    tunes,
  };
}
