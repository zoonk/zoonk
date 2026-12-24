import "server-only";
import { and, prisma } from "@zoonk/db";
import { getSkillArea } from "../path/graph-areas";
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
  const { graph, settings } = state;
  const skipped = new Set(settings.skippedAreas);

  const takenOut = new Set(
    graph.skills.filter((skill) => skipped.has(getSkillArea(skill))).map((skill) => skill.skillId),
  );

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
      ? await prisma.orm.public.LessonSkill.where((row) =>
          and(row.lessonId.in(lessonIds), row.skillId.in([...skillIds])),
        )
          .select("lessonId")
          .all()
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
