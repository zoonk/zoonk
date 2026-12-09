import { type PlanItem, type PlanItemKind } from "@zoonk/db";
import { getUnitCallKey } from "../planner/plan-items";
import { getBossKey, getLessonKey, getSkillKey } from "../planner/plan-units";

export type PathItemKind = Exclude<PlanItemKind, "mock" | "review">;

export type PathItem = Pick<
  PlanItem,
  "chapterId" | "lessonId" | "lessons" | "phase" | "skillId" | "status"
> & {
  /** Null for an item worked out from the plan and not saved yet. */
  id: string | null;
  /** The same for an item before and after it's saved. */
  key: string;
  kind: PathItemKind;
  title: string;
};

export function getItemKey({
  chapterId,
  id,
  kind,
  lessonId,
  phase,
  skillId,
}: Pick<PathItem, "chapterId" | "id" | "kind" | "lessonId" | "phase" | "skillId">): string {
  if (lessonId) {
    return getLessonKey(lessonId);
  }

  if (kind === "boss") {
    return getBossKey(phase);
  }

  if (kind === "checkpoint" && chapterId) {
    return getUnitCallKey(chapterId);
  }

  if (kind === "lesson" && skillId) {
    return getSkillKey(skillId);
  }

  return kind === "chapter" && chapterId ? `chapter:${chapterId}` : `item:${id}`;
}
