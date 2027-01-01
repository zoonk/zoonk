import { decodeHtmlEntities } from "@zoonk/ai/tasks/_utils/html-entities";
import { type LanguageLessonContent } from "@zoonk/ai/tasks/language/language-lesson";
import { definitionNamesWord } from "@zoonk/ai/tasks/language/language-lesson-rules";
import { repairPlainText } from "@zoonk/ai/tasks/language/learner-text";
import {
  listWordKeys,
  normalizeDistractorKey,
  sanitizeDistractors,
} from "@zoonk/utils/distractors";
import { replaceEmDashes } from "@zoonk/utils/em-dashes";
import { normalizePunctuation } from "@zoonk/utils/string";
import { toPlainLine } from "@zoonk/utils/text-repairs";
import { isRomanizationOf, toStoredRomanization } from "./romanization";

const CYRILLIC = /\p{Script=Cyrillic}/u;

/** Glued to a word, a dash makes one tile of two ("tea—I'll"). Russian writes "is" as one: "Это — чай". */
function withoutDashes(text: string): string {
  return CYRILLIC.test(text) ? text : replaceEmDashes(text);
}

export function cleanText(text: string): string {
  return withoutDashes(normalizePunctuation(repairPlainText(text)).trim());
}

export function cleanProse(text: string): string {
  return withoutDashes(normalizePunctuation(decodeHtmlEntities(text)).trim());
}

export function cleanOptional(text: string | null): string | null {
  const cleaned = text ? cleanText(text) : "";
  return cleaned || null;
}

export function cleanRomanization({
  language,
  romanization,
  text,
}: {
  language: string;
  romanization: string | null;
  text: string;
}): string | null {
  const cleaned = cleanOptional(romanization);
  const written = cleaned && isRomanizationOf({ romanization: cleaned, text }) ? cleaned : null;
  return toStoredRomanization({ language, romanization: written, text });
}

export function withoutWordsOf({
  distractors,
  text,
}: {
  distractors: string[];
  text: string;
}): string[] {
  const keys = new Set(listWordKeys(text));

  return sanitizeDistractors({
    distractors: distractors.map((value) => repairPlainText(value)),
    input: text,
  }).filter((distractor) => !keys.has(normalizeDistractorKey(distractor)));
}

export function cleanAlsoRight({ alsoRight }: { alsoRight?: string[] }) {
  return alsoRight ? { alsoRight: alsoRight.map((text) => cleanText(text)).filter(Boolean) } : {};
}

export function hasMeaning({
  sameLanguage,
  word,
}: {
  sameLanguage: boolean;
  word: LanguageLessonContent["words"][number];
}): boolean {
  return (
    Boolean(word.translation) &&
    !(sameLanguage && definitionNamesWord({ definition: word.translation, word: word.word }))
  );
}

export function cleanPlainLine(text: string): string {
  return cleanText(text.includes("`") ? toPlainLine(text) : text);
}
