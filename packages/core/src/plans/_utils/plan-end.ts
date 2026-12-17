import { type PlanItem } from "@zoonk/db";
import { LEARN_KINDS } from "../path/plan-item-rules";
import { isWorkFinished } from "./work-progress";

export function areLessonsFinished({
  items,
}: {
  items: readonly Pick<PlanItem, "kind" | "status">[];
}): boolean {
  const lessons = items.filter((item) => LEARN_KINDS.has(item.kind) && item.status !== "skipped");
  return lessons.length > 0 && lessons.every((item) => isWorkFinished(item.status));
}
