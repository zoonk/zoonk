import { type SupportedLocale } from "@zoonk/utils/locale";
import { type InstrumentFamily, type MethodWords } from "../contract";
import { instruments } from "../find-instrument";
import { type LessonKey } from "../method/lesson-keys";
import { methodOf } from "../method/method-of";
import { de } from "./de";
import { en } from "./en";
import { es } from "./es";
import { fr } from "./fr";
import { it } from "./it";
import { ja } from "./ja";
import { ko } from "./ko";
import { type LanguageWords } from "./language-words";
import { pl } from "./pl";
import { pt } from "./pt";
import { tr } from "./tr";

const languages: Record<SupportedLocale, LanguageWords> = {
  de,
  en,
  es,
  fr,
  it,
  ja,
  ko,
  pl,
  pt,
  tr,
};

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
  const words = languages[language];

  return {
    chapters: words.chapters,
    course: words.course,
    instruments: words.instruments,
    lessons: {
      bowed: familyWords(words, "bowed"),
      brass: familyWords(words, "brass"),
      frets: familyWords(words, "frets"),
      keys: familyWords(words, "keys"),
      voice: familyWords(words, "voice"),
      woodwind: familyWords(words, "woodwind"),
    },
    secondStage: words.secondStage,
    tunes: words.tunes,
  };
}
