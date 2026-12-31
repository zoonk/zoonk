import { isReadingLesson } from "../language/reading/reading-lesson-identity";

const LANGUAGE_LESSON_TIME_FACTOR = 0.84;

export function getDefaultLessonMinutes({
  estimatedMinutes,
  identityKey,
  targetLanguage,
}: {
  estimatedMinutes: number;
  identityKey: string;
  targetLanguage: string | null;
}): number {
  if (targetLanguage === null || isReadingLesson({ identityKey })) {
    return estimatedMinutes;
  }

  return Math.max(1, Math.round(estimatedMinutes * LANGUAGE_LESSON_TIME_FACTOR));
}
