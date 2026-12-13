import { type PlanItem } from "@zoonk/db";

/** A selected in-memory item can have a logical key without a persisted row ID. */
export type SessionPlanItem = Pick<
  PlanItem,
  | "chapterId"
  | "completedAt"
  | "facts"
  | "kind"
  | "lessonId"
  | "lessons"
  | "minutes"
  | "phase"
  | "position"
  | "skillId"
  | "status"
  | "titleSnapshot"
> & { id: string | null; key?: string };

/** Only internal projection maps use a logical key in place of an absent row ID. */
