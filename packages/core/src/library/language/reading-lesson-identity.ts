import { countReadingLessons } from "@zoonk/utils/reading-lessons";
import { ALPHABET_IDENTITY_PREFIX, getAlphabetIdentityKey } from "./alphabet/alphabet-identity";

export function isReadingLesson({ identityKey }: { identityKey: string }): boolean {
  return identityKey.startsWith(ALPHABET_IDENTITY_PREFIX);
}

/** One per writing system and place, so `number` counts from 1 in course order. */
export function getReadingLessonKey({
  number,
  targetLanguage,
}: {
  number: number;
  targetLanguage: string;
}): string {
  return `${getAlphabetIdentityKey(targetLanguage)}:${number}`;
}

/** A chapter's own reading lesson, by its place in the band; null past the script's last one. */
export function getChapterReadingKey({
  language,
  position,
  targetLanguage,
}: {
  language: string;
  position: number;
  targetLanguage: string;
}): string | null {
  const number = position + 1;

  return number <= countReadingLessons({ readerLanguage: language, targetLanguage })
    ? getReadingLessonKey({ number, targetLanguage })
    : null;
}
