import { type PlanItemStatus } from "@zoonk/db";
import { type ExistingPlanItem } from "../path/plan-items";

export type WorkProgress = "setAside" | "studied" | "testedOut" | "todo";

const PROGRESS: Record<PlanItemStatus, WorkProgress> = {
  done: "studied",
  skipped: "setAside",
  testedOut: "testedOut",
  todo: "todo",
};

export function getWorkProgress(status: PlanItemStatus): WorkProgress {
  return PROGRESS[status];
}

export function isWorkFinished(status: PlanItemStatus): boolean {
  const progress = getWorkProgress(status);
  return progress === "studied" || progress === "testedOut";
}

type CountedLesson = Pick<ExistingPlanItem, "lessons" | "status">;

export function countLessonProgress(lessons: readonly CountedLesson[]) {
  return lessons.reduce(
    (counts, item) => {
      const progress = getWorkProgress(item.status);

      if (progress === "setAside") {
        return counts;
      }

      const count = Math.max(1, item.lessons ?? 1);

      return {
        known: counts.known + (progress === "testedOut" ? count : 0),
        studied: counts.studied + (progress === "studied" ? count : 0),
        total: counts.total + count,
      };
    },
    { known: 0, studied: 0, total: 0 },
  );
}
