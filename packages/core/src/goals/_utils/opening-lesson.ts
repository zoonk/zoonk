import "server-only";
import { type Lesson } from "@zoonk/db";
import { inLearnerScript } from "../../language/reading-script/_utils/learner-script";
import { getDefaultLessonMinutes } from "../../library/lessons/lesson-minutes";

export type OpeningLesson = { id: string; minutes: number; title: string };

export const OPENING_LESSON = {
  estimatedMinutes: true,
  id: true,
  identityKey: true,
  targetLanguage: true,
  title: true,
} as const;

/** Internal: named as the goal's learner reads it. */
export async function toOpeningLesson(
  lesson: Pick<Lesson, keyof typeof OPENING_LESSON>,
  userId: string,
): Promise<OpeningLesson> {
  return {
    id: lesson.id,
    minutes: getDefaultLessonMinutes(lesson),
    title: await inLearnerScript(lesson.title, {
      fresh: true,
      language: lesson.targetLanguage,
      userId,
    }),
  };
}
