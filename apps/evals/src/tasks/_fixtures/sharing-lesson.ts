import { type LessonSpec } from "@zoonk/ai/tasks/lesson-spec/lesson-spec-rules";
import { type CheckLessonQualityParams } from "@zoonk/ai/tasks/quality/lesson-quality-check";
import recorded from "./sharing-lesson.json";

/** A lesson for 8 to 10 as it was published (23 Dec 2026), read whole and good to give a child. */
export const SHARING_LESSON = recorded as unknown as {
  lesson: CheckLessonQualityParams["lesson"];
  spec: LessonSpec;
};

export const SHARING_LESSON_PLACE = {
  chapterTitle: "Até onde vai a mensagem?",
  country: "BR",
  courseTitle: "Computação, 3º ano",
  language: "pt",
  level: "beginner",
  stage: "children",
} as const;
