import { type ExistingPlanItem } from "./plan-items";
import { type PlannerLesson } from "./plan-units";

export function getSettledSkillIds({
  items,
  lessons,
  missedSkillIds = new Set(),
}: {
  items: readonly Pick<ExistingPlanItem, "kind" | "lessonId" | "skillId" | "status">[];
  lessons: readonly Pick<PlannerLesson, "lessonId" | "linkedSkillIds" | "skillIds">[];
  missedSkillIds?: ReadonlySet<string>;
}): Set<string> {
  const taughtBy = new Map(lessons.map((lesson) => [lesson.lessonId, lesson]));

  const left = new Set(
    items.flatMap((item) =>
      item.kind === "lesson" && item.skillId && item.status === "todo" ? [item.skillId] : [],
    ),
  );

  const known = new Set(
    items.flatMap((item) => {
      if (item.kind !== "lesson" || !item.skillId || missedSkillIds.has(item.skillId)) {
        return [];
      }

      if (!item.lessonId) {
        return item.status === "todo" || item.status === "skipped" ? [] : [item.skillId];
      }

      if (item.status !== "testedOut") {
        return [];
      }

      const lesson = taughtBy.get(item.lessonId);

      return !lesson || lesson.linkedSkillIds || lesson.skillIds.includes(item.skillId)
        ? [item.skillId]
        : lesson.skillIds;
    }),
  );

  return known.difference(left);
}

/** Situations the learner finished a lesson in. */
export function getStartedSkillIds(
  items: readonly Pick<ExistingPlanItem, "kind" | "skillId" | "status">[],
): Set<string> {
  return new Set(
    items.flatMap((item) =>
      item.kind === "lesson" && item.skillId && item.status === "done" ? [item.skillId] : [],
    ),
  );
}
