import { type LessonSpec } from "@zoonk/ai/tasks/lesson-spec/lesson-spec-rules";
import { type CheckLessonQualityParams } from "@zoonk/ai/tasks/quality/lesson-quality-check";
import recorded from "./big-numbers-lesson.json";

/**
 * A lesson on an item that asks children to write numbers, which a phone can't take: a review held
 * back three drafts of it for having no field to write in (27 Dec 2026).
 */
export const BIG_NUMBERS_LESSON = recorded as unknown as {
  lesson: CheckLessonQualityParams["lesson"];
  spec: LessonSpec;
};

export const BIG_NUMBERS_PLACE = {
  chapterTitle: "O lugar muda o número",
  country: "BR",
  courseTitle: "Matemática, 5º ano",
  language: "pt",
  level: "beginner",
  stage: "children",
} as const;
