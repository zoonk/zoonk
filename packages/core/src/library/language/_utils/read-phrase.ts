import { segmentWords, trimPunctuation } from "@zoonk/utils/string";
import { type LanguageLessonInputs } from "./language-lesson-inputs";

/** How a phrase the lesson shows is read: by the lesson's own words first, then its chapter's. */
export function readPhrase({
  knownReadings = [],
  romanizations,
  text,
}: Pick<LanguageLessonInputs, "knownReadings"> & {
  romanizations: ReadonlyMap<string, string>;
  text: string;
}): string | null {
  // "ではまた" is one tile to the learner and two words to a segmenter.
  const whole = romanizations.get(trimPunctuation(text));
  const segments = segmentWords(text);
  const words = segments.flatMap((word) => romanizations.get(trimPunctuation(word)) ?? []);

  if (whole || (words.length > 0 && words.length === segments.length)) {
    return whole ?? words.join(" ");
  }

  return knownReadings.find((row) => row.word === text)?.romanization ?? null;
}
