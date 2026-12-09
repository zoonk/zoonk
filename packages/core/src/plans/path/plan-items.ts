import { type PlanItem, type PlanItemKind, type PlanItemStatus } from "@zoonk/db";
import { readUnitCallFact } from "../_utils/unit-call-fact";
import { getBossKey, getLessonKey, getSkillKey } from "./plan-units";

export type ExistingPlanItem = {
  chapterId: string | null;
  completedAt: Date | null;
  id: string;
  facts?: PlanItem["facts"];
  kind: PlanItemKind;
  lessonId: string | null;
  lessons?: number | null;
  phase: number;
  position: number;
  skillId: string | null;
  status: PlanItemStatus;
  titleSnapshot: string;
};

export function getItemKey(
  item: Pick<ExistingPlanItem, "chapterId" | "kind" | "lessonId" | "phase" | "skillId"> & {
    facts?: unknown;
    id: string | null;
  },
): string {
  if (item.lessonId) {
    return getLessonKey(item.lessonId);
  }

  if (item.kind === "lesson" && item.skillId) {
    return getSkillKey(item.skillId);
  }

  if (item.kind === "boss") {
    return getBossKey(item.phase);
  }

  if (item.kind === "checkpoint" && item.chapterId && readUnitCallFact(item.facts)) {
    return getUnitCallKey(item.chapterId);
  }

  return item.kind === "chapter" && item.chapterId
    ? `chapter:${item.chapterId}`
    : `item:${item.id}`;
}

export function getUnitCallKey(chapterId: string): string {
  return `call:${chapterId}`;
}
