import "server-only";
import { db } from "@zoonk/db";
import { getSkippedSkillIds } from "../../sessions/_utils/review-skills";
import { type PlanState } from "../path/plan-state";
import { type PlanContext } from "./plan-context";

/** Topics in a skipped area stay out of the plan, missed or not. */
export function withoutSkippedAreas({
  skillIds,
  state,
}: {
  skillIds: readonly string[];
  state: PlanState;
}): string[] {
  const takenOut = getSkippedSkillIds(state);
  return [...new Set(skillIds)].filter((skillId) => !takenOut.has(skillId));
}

export async function findTestedOutItemIds({
  context,
  skillIds,
}: {
  context: PlanContext;
  skillIds: ReadonlySet<string>;
}): Promise<Set<string>> {
  if (skillIds.size === 0) {
    return new Set();
  }

  const testedOut = context.items.filter((item) => item.status === "testedOut");
  const lessonIds = testedOut.flatMap((item) => item.lessonId ?? []);

  const taught =
    lessonIds.length > 0
      ? await db.query.lessonSkills.findMany({
          columns: { lessonId: true },
          where: { lessonId: { in: [...lessonIds] }, skillId: { in: [...skillIds] } },
        })
      : [];

  const teaching = new Set(taught.map((row) => row.lessonId));

  const lessons = testedOut.filter(
    (item) =>
      (item.skillId !== null && skillIds.has(item.skillId)) ||
      (item.lessonId !== null && teaching.has(item.lessonId)),
  );

  return new Set(lessons.map((item) => item.id));
}

export function restorePlanItems({
  context,
  ids,
}: {
  context: PlanContext;
  ids: ReadonlySet<string>;
}): PlanContext {
  const items = context.items.map((item) =>
    ids.has(item.id) ? { ...item, completedAt: null, status: "todo" as const } : item,
  );

  return { ...context, items };
}
