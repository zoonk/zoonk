import { type PlanItem, type PlanItemKind, type PlanItemStatus } from "@zoonk/db";

export type ExistingPlanItem = {
  chapterId: string | null;
  completedAt: Date | null;
  id: string;
  facts?: PlanItem["facts"];
  kind: PlanItemKind;
  lessonId: string | null;
  lessons?: number | null;
  position: number;
  skillId: string | null;
  stage: number | null;
  stageId?: number | null;
  status: PlanItemStatus;
  titleSnapshot: string;
};
