import "server-only";
import { type Filter } from "@zoonk/db";
import { EXAM_LANGUAGE_LESSON_WHERE } from "../../library/_utils/exam-language-lesson";
import { libraryRowsVisibleTo } from "../../library/_utils/library-visibility";
import { SECOND_TAKE_KEY_WHERE } from "../../library/second-takes/second-take-identity";

/**
 * Lessons that may teach a mistake's skill again, never one set aside; an exam's on a language, only from their plan,
 * and none of a school's.
 */
export function teachingLessonsFor(userId: string) {
  return {
    ...libraryRowsVisibleTo(userId),
    NOT: {
      OR: [
        SECOND_TAKE_KEY_WHERE,
        { ...EXAM_LANGUAGE_LESSON_WHERE, NOT: { planItems: { plan: { goal: { userId } } } } },
      ],
    },
    setAsideAt: { isNull: true },
    stage: { isNull: true },
  } satisfies Filter<"lessons">;
}
