import { type DrawingPlan } from "@zoonk/ai/tasks/drawn-lesson/drawing-plan";
import { type LessonBrief } from "@zoonk/ai/tasks/drawn-lesson/drawn-lesson-prompt";
import lessons from "./drawn-lessons.json";

export type DrawnLessonCase = {
  brief: LessonBrief;
  id: string;
  plan: DrawingPlan;
  program: string;
  usedSituations: string[];
};

/** They were briefed before a brief also said what a lesson is practiced on, which no drawing reads. */
export function toDrawnBrief(brief: Omit<LessonBrief, "made" | "practice">): LessonBrief {
  return { ...brief, made: "drawing", practice: { does: "", tool: null } };
}

/** Lessons the app's own workflow briefed and drew (27 Dec 2026), from unrelated subjects. */
export const DRAWN_LESSONS = (lessons as unknown as DrawnLessonCase[]).map(
  ({ brief, ...lesson }) => ({ ...lesson, brief: toDrawnBrief(brief) }),
);
