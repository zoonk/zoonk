import "server-only";
import { type Goal, type Plan, type PlanItem, type TransactionClient } from "@zoonk/db";
import { loadSkillSurvivors } from "../../learner/_utils/update-learner-skill";
import { getSkippedSkillIds } from "../../sessions/_utils/review-skills";
import { type PlanGraphSkill, parsePlanGraph, parsePlanSettings } from "../path/plan-state";
import { type PlannerLesson } from "../path/plan-units";
import { getSpareLessons, keepTopicLessons } from "../path/topic-lessons";
import { type CountedLesson, type PlanScope, type UnwrittenLessons } from "./half-studied";
import { loadGoalPlannerLessons } from "./planner-lessons";
import { loadSkillLessonOrders } from "./skill-lesson-orders";
import { getWorkProgress } from "./work-progress";

type ScopeGoal = Pick<Goal, "examBlueprintId" | "kind" | "language" | "primaryCourseId" | "userId">;

type ScopeItem = Pick<PlanItem, "chapterId" | "kind" | "lessonId" | "skillId" | "status">;

/** A lesson the plan holds that the planner doesn't load, such as a quick lesson, at its item's skill. */
function listHeldLessons({
  items,
  loaded,
  removed,
}: {
  items: readonly ScopeItem[];
  loaded: ReadonlySet<string>;
  removed: ReadonlySet<string>;
}): CountedLesson[] {
  const held = items.flatMap((item) =>
    item.kind === "lesson" &&
    item.lessonId &&
    !loaded.has(item.lessonId) &&
    getWorkProgress(item.status) !== "setAside" &&
    !removed.has(item.skillId ?? "")
      ? [
          {
            chapterId: item.chapterId,
            lessonId: item.lessonId,
            skillIds: item.skillId ? [item.skillId] : [],
          },
        ]
      : [],
  );

  return [...new Map(held.map((lesson) => [lesson.lessonId, lesson])).values()];
}

/** Each kept skill's estimates beyond its written lessons, merged entries' estimates together. */
function listUnwritten({
  entries,
  lessons,
}: {
  entries: readonly PlanGraphSkill[];
  lessons: readonly CountedLesson[];
}): UnwrittenLessons[] {
  const written = Map.groupBy(
    lessons.flatMap((lesson) => lesson.skillIds),
    (skillId) => skillId,
  );

  const estimated = Map.groupBy(
    entries.filter((entry) => !entry.outlined),
    (entry) => entry.skillId,
  );

  return [...estimated].map(([skillId, merged]) => ({
    lessons: Math.max(
      0,
      merged.reduce((sum, entry) => sum + entry.lessons, 0) - (written.get(skillId)?.length ?? 0),
    ),
    skillId,
  }));
}

/**
 * Read from content links, never from how the planner shares lessons out: none in an area the
 * learner removed or held back for good, and none past a topic's size. A merged graph entry keeps
 * its own area and estimate under the skill it merged into; otherwise a skill's first entry stands for it, as a re-plan resolves it.
 */
export async function loadPlanScope(
  db: TransactionClient,
  {
    goal,
    plan,
  }: { goal: ScopeGoal; plan: Pick<Plan, "graph" | "settings"> & { items: readonly ScopeItem[] } },
): Promise<PlanScope> {
  const graph = parsePlanGraph(plan.graph);

  const survivorOf = await loadSkillSurvivors(
    graph.skills.map((skill) => skill.skillId),
    db,
  );

  const removed = getSkippedSkillIds({ graph, settings: plan.settings });

  const kept = graph.skills.flatMap((skill) =>
    removed.has(skill.skillId) ? [] : { ...skill, skillId: survivorOf(skill.skillId) },
  );

  const keptIds = new Set(kept.map((entry) => entry.skillId));
  const graphSkillIds = [...new Set(graph.skills.map((skill) => survivorOf(skill.skillId)))];

  const skills = [...Map.groupBy(kept, (entry) => entry.skillId).values()].flatMap(
    ([first, ...rest]) =>
      first
        ? {
            ...first,
            outlined: [first, ...rest].every((entry) => entry.outlined === true) || undefined,
          }
        : [],
  );

  // An award reads the course start the plan saved, never the goal's details the learner can edit.
  const [loaded, orders] = await Promise.all([
    loadGoalPlannerLessons({
      db,
      goal: {
        examBlueprintId: goal.examBlueprintId,
        kind: goal.kind,
        language: goal.language,
        primaryCourseId: goal.primaryCourseId,
      },
      graph: { ...graph, skills },
      userId: goal.userId,
    }),
    loadSkillLessonOrders(
      skills.map((skill) => skill.skillId),
      db,
    ),
  ]);

  const planned = new Set(
    keepTopicLessons({
      graph: { ...graph, skills },
      items: plan.items,
      lessons: loaded,
      orders,
      settings: parsePlanSettings(plan.settings),
      spare: getSpareLessons(goal),
    }).map((lesson) => lesson.lessonId),
  );

  const removedIds = new Set(graphSkillIds.filter((skillId) => !keptIds.has(skillId)));

  const withHeld = (written: readonly PlannerLesson[]): CountedLesson[] => [
    ...written.map(({ chapterId, lessonId, linkedSkillIds, skillIds }) => ({
      chapterId,
      lessonId,
      skillIds: linkedSkillIds ?? skillIds,
    })),
    ...listHeldLessons({
      items: plan.items,
      loaded: new Set(written.map((lesson) => lesson.lessonId)),
      removed: removedIds,
    }),
  ];

  const lessons = withHeld(loaded.filter((lesson) => planned.has(lesson.lessonId)));

  return {
    courseLessons: withHeld(loaded),
    graphSkillIds,
    keptSkills: skills.map(({ courseIds, skillId }) => ({ courseIds, skillId })),
    lessons,
    unwritten: listUnwritten({ entries: kept, lessons }),
  };
}
