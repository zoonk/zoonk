import { type PlanItem } from "@zoonk/db";
import { isPathFinished, isPathLessonFinished } from "../path/path-progress";
import { LEARN_KINDS } from "../path/plan-item-rules";
import { getWorkProgress } from "./work-progress";

export const isTodo = (item: Pick<PlanItem, "status">) => getWorkProgress(item.status) === "todo";

export function isPlanFinished({
  items,
  phaseChallengesRequired = true,
}: {
  items: readonly Pick<PlanItem, "kind" | "phase" | "status">[];
  phaseChallengesRequired?: boolean;
}) {
  return isPathFinished({ items, phaseChallengesRequired });
}

export function areLessonsFinished({
  items,
}: {
  items: readonly Pick<PlanItem, "kind" | "status">[];
}): boolean {
  const lessons = items.filter((item) => LEARN_KINDS.has(item.kind) && item.status !== "skipped");
  return lessons.length > 0 && lessons.every((item) => isPathLessonFinished(item));
}
