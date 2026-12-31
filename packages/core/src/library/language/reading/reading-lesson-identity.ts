import { type ContentStage } from "@zoonk/db/enums";
import { countReadingLessons } from "@zoonk/utils/reading-lessons";

export const READING_IDENTITY_PREFIX = "alphabet:";

/** A reading lesson's `identityKey`, as a database filter. */
export const IS_READING_LESSON = { identityKey: { like: `${READING_IDENTITY_PREFIX}%` } } as const;

export function isReadingLesson({ identityKey }: { identityKey: string }): boolean {
  return identityKey.startsWith(READING_IDENTITY_PREFIX);
}

/**
 * One per writing system and place, so `number` counts from 1 in course order, and simplified
 * (`zh`) and traditional (`zh-TW`) Chinese get their own. The one lesson an earlier release wrote
 * for each script has no number, so it never stands in for a chapter's: it has none of its words.
 */
export function getReadingLessonKey({
  number,
  stage,
  targetLanguage,
}: {
  number: number;
  stage?: ContentStage | null;
  targetLanguage: string;
}): string {
  const { language, script } = new Intl.Locale(targetLanguage).maximize();
  return `${READING_IDENTITY_PREFIX}${stage ? `${stage}:` : ""}${language}-${script}:${number}`;
}

/** A chapter's own reading lesson, by its place in the band; null past the script's last one. */
export function getChapterReadingKey({
  language,
  position,
  stage,
  targetLanguage,
}: {
  language: string;
  position: number;
  stage?: ContentStage | null;
  targetLanguage: string;
}): string | null {
  const number = position + 1;

  return number <= countReadingLessons({ readerLanguage: language, targetLanguage })
    ? getReadingLessonKey({ number, stage, targetLanguage })
    : null;
}
