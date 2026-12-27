import { type DrawingPlan } from "@zoonk/ai/tasks/drawn-lesson/drawing-plan";
import { type DrawnLessonBrief } from "@zoonk/ai/tasks/drawn-lesson/drawn-lesson-prompt";
import lessons from "./drawn-lessons.json";

export type DrawnLessonCase = {
  brief: DrawnLessonBrief;
  id: string;
  plan: DrawingPlan;
  program: string;
  usedSituations: string[];
};

/** Lessons the app's own workflow briefed and drew (27 Dec 2026), from unrelated subjects. */
// oxlint-disable-next-line typescript/no-unsafe-type-assertion -- Recorded from the tasks that return these.
export const DRAWN_LESSONS = lessons as unknown as DrawnLessonCase[];
