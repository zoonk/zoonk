import { type PlanItem, type PlanItemKind } from "@zoonk/db";

export const LEARN_KINDS: ReadonlySet<PlanItemKind> = new Set(["chapter", "lesson"]);

type WritingIdentity = Pick<PlanItem, "chapterId" | "kind" | "lessonId">;

export function isWritingItem(item: WritingIdentity): boolean {
  return item.kind === "lesson" && item.lessonId === null && item.chapterId === null;
}

export function isStandIn(item: WritingIdentity & Pick<PlanItem, "skillId">): boolean {
  return isWritingItem(item) && item.skillId !== null;
}
