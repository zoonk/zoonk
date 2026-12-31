import "server-only";
import { type PlanItem } from "@zoonk/db";
import { groupLevelItems } from "../../../language/levels/plan-levels";
import { type SavedPlan } from "../../../learner/facts/saved-plan";
import { CACHED_TAUGHT_ROWS, type TaughtRows, toIdKey } from "../../../library/_utils/shared-rows";
import { type CountedLesson } from "../../../plans/_utils/half-studied";
import { parsePlanGraph } from "../../../plans/path/plan-state";
import { getSkippedSkillIds } from "../../../sessions/_utils/review-skills";

/**
 * The plan skills each of the plan's written lessons teaches, its own and its unit's outside a
 * removed area, from shared cached rows. The award reads the planner's lessons instead, so a lesson
 * in two units or one a course filter leaves out can read differently here.
 */
export async function readLessonSkills(
  plan: Pick<SavedPlan, "graph" | "settings"> & {
    items: readonly Pick<PlanItem, "chapterId" | "kind" | "lessonId">[];
  },
  rows: TaughtRows = CACHED_TAUGHT_ROWS,
): Promise<CountedLesson[]> {
  const graph = parsePlanGraph(plan.graph);
  const removed = getSkippedSkillIds({ graph, settings: plan.settings });

  const kept = new Set(
    graph.skills.flatMap((skill) => (removed.has(skill.skillId) ? [] : skill.skillId)),
  );

  const lessons = plan.items.filter((item) => item.kind === "lesson" && item.lessonId);

  const [lessonRows, chapterRows] = await Promise.all([
    rows.lessonSkills(toIdKey(plan.items.map((item) => item.lessonId))),
    rows.chapterSkills(toIdKey(lessons.map((item) => item.chapterId))),
  ]);

  const own = Map.groupBy(lessonRows, (row) => row.lessonId);
  const unit = Map.groupBy(chapterRows, (row) => row.chapterId);

  return lessons.flatMap((item) => {
    const taught = [
      ...(own.get(item.lessonId ?? "") ?? []),
      ...(unit.get(item.chapterId ?? "") ?? []),
    ];

    const skillIds = [...new Set(taught.map((row) => row.skillId))].filter((id) => kept.has(id));

    return item.lessonId && skillIds.length > 0
      ? { chapterId: item.chapterId, lessonId: item.lessonId, skillIds }
      : [];
  });
}

/** The items' lessons by the CEFR level they count at in the plan. A write passes its own `rows`. */
export async function readLevelItems<
  Item extends Pick<PlanItem, "chapterId" | "kind" | "lessonId" | "skillId">,
>({
  items,
  plan,
  rows = CACHED_TAUGHT_ROWS,
}: {
  items: readonly Item[];
  plan: Pick<SavedPlan, "graph" | "settings">;
  rows?: TaughtRows;
}) {
  const lessons = await readLessonSkills(
    { graph: plan.graph, items, settings: plan.settings },
    rows,
  );

  const skills = await rows.skillLevels(
    toIdKey([
      ...lessons.flatMap((lesson) => lesson.skillIds),
      ...items.map((item) => (item.kind === "lesson" ? item.skillId : null)),
    ]),
  );

  return groupLevelItems({
    items,
    scope: { lessons },
    skills: new Map(skills.map((skill) => [skill.id, skill])),
  });
}
