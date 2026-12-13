import { type PlanItem, type PlanItemKind, type PlanItemStatus } from "@zoonk/db";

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

export function getUnitCallKey(chapterId: string): string {
  return `call:${chapterId}`;
}
