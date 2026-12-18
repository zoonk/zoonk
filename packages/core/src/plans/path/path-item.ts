import { type PlanItem, type PlanItemKind } from "@zoonk/db";
import { type PlanItemFacts } from "../_utils/plan-item-facts";
import { getLessonKey, getSkillKey } from "../path/plan-units";

const CLOSER_KINDS = ["practice", "checkpoint", "boss"] as const satisfies PlanItemKind[];

export type CloserKind = (typeof CLOSER_KINDS)[number];

export type PathItem = Pick<
  PlanItem,
  "chapterId" | "completedAt" | "lessonId" | "lessons" | "skillId" | "stage" | "status"
> & {
  facts: PlanItemFacts | null;
  /** Null for an item worked out from the plan and not saved yet. */
  id: string | null;
  /** The same for an item before and after it's saved. */
  key: string;
  kind: PlanItemKind;
  title: string;
};

export function isCloser<Item extends Pick<PathItem, "kind">>(
  item: Item,
): item is Item & { kind: CloserKind } {
  return CLOSER_KINDS.some((kind) => kind === item.kind);
}

/** The key of a unit's closer played as a practice, which no subscription change turns into a call. */
export function getUnitPracticeKey(firstLessonKey: string): string {
  return `practice:${firstLessonKey}`;
}

export function getItemKey({
  chapterId,
  facts,
  id,
  kind,
  lessonId,
  skillId,
  stage,
}: Pick<
  PathItem,
  "chapterId" | "facts" | "id" | "kind" | "lessonId" | "skillId" | "stage"
>): string {
  if (lessonId) {
    return getLessonKey(lessonId);
  }

  if (kind === "boss" && stage !== null) {
    return `boss:${stage}`;
  }

  if ((kind === "checkpoint" || kind === "practice") && facts?.firstLessonKey) {
    return `${kind}:${facts.firstLessonKey}`;
  }

  if (kind === "lesson" && skillId) {
    return `${getSkillKey(skillId)}#${facts?.offset ?? 0}`;
  }

  return kind === "chapter" && chapterId ? `chapter:${chapterId}` : `item:${id}`;
}
