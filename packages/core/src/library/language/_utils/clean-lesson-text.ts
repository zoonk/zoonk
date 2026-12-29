import { decodeHtmlEntities } from "@zoonk/ai/tasks/_utils/html-entities";
import { type LanguageLessonContent } from "@zoonk/ai/tasks/language/language-lesson";
import { definitionNamesWord } from "@zoonk/ai/tasks/language/language-lesson-rules";
import { repairPlainText } from "@zoonk/ai/tasks/language/learner-text";
import { normalizeDistractorKey, sanitizeDistractors } from "@zoonk/utils/distractors";
import { normalizePunctuation, segmentWords } from "@zoonk/utils/string";
import { toPlainLine } from "@zoonk/utils/text-repairs";
import { isRomanizationOf, toStoredRomanization } from "./romanization";

export function cleanText(text: string): string {
  return normalizePunctuation(repairPlainText(text)).trim();
}

export function cleanProse(text: string): string {
  return normalizePunctuation(decodeHtmlEntities(text)).trim();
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

function toWordKeys(text: string): Set<string> {
  return new Set(segmentWords(text).map((word) => normalizeDistractorKey(word)));
}

export function withoutWordsOf({
  distractors,
  text,
}: {
  distractors: string[];
  text: string;
}): string[] {
  const keys = toWordKeys(text);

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
