import "server-only";
import { EXAM_LANGUAGE_LESSON_WHERE } from "../../library/_utils/exam-language-lesson";
import { libraryRowsVisibleTo } from "../../library/_utils/library-visibility";
import { SECOND_TAKE_KEY_WHERE } from "../../library/second-takes/second-take-identity";

/** Lessons that may teach a mistake's skill again; an exam's on a language, only from their plan, and none of a school's. */
export function teachingLessonsFor(userId: string) {
  return {
    ...libraryRowsVisibleTo(userId),
    NOT: [
      SECOND_TAKE_KEY_WHERE,
      { ...EXAM_LANGUAGE_LESSON_WHERE, planItems: { none: { plan: { goal: { userId } } } } },
    ],
    stage: null,
  };
}
