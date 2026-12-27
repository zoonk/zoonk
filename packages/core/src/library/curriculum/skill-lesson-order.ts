import "server-only";
import { type ServiceTier } from "@zoonk/ai/provider-options";
import { orderSkillLessons } from "@zoonk/ai/tasks/curriculum/skill-lesson-order";
import { type Plan, db, matching, tables } from "@zoonk/db";
import { hashKeyed } from "../../plans/_utils/plan-inputs-key";
import { loadSkillLessons } from "../../plans/_utils/planner-lessons";
import { getSkillCourses } from "../../plans/_utils/skill-courses";
import { parsePlanGraph } from "../../plans/path/plan-state";
import { type PlannerLesson } from "../../plans/path/plan-units";
import { listOverfullTopics } from "../../plans/path/topic-lessons";
import { type ContentAnalytics, toContentAnalytics } from "../generation/content-analytics";
import { LIBRARY_BANK } from "../items/question-bank";
import { EVERYONE } from "../private-to";

/** The Library's lessons for each skill: what every learner can be given. */
function loadPublicLessons(
  input: Pick<Parameters<typeof loadSkillLessons>[0], "skillCourses"> & { skillIds: string[] },
) {
  return loadSkillLessons({
    ...input,
    bank: LIBRARY_BANK,
    goal: { examBlueprintId: null, kind: "learn", language: "" },
    userId: null,
  });
}

function getLessonSetKey(lessons: readonly PlannerLesson[]): string {
  return hashKeyed(new Set(lessons.map((lesson) => lesson.lessonId)));
}

/** The plan's shared topics whose courses hold more than it asks for, in no order it can use yet. */
async function listUnorderedSkills({
  only,
  plan,
}: {
  only: ReadonlySet<string> | null;
  plan: Pick<Plan, "graph">;
}): Promise<string[]> {
  const graph = parsePlanGraph(plan.graph);

  // The whole plan's lessons, since the topics that share a chapter divide its lessons between them.
  const lessons = await loadPublicLessons({
    skillCourses: getSkillCourses(graph),
    skillIds: graph.skills.map((skill) => skill.skillId),
  });

  const overfull = listOverfullTopics({ graph, lessons }).filter(
    ({ skill }) => !only || only.has(skill.skillId),
  );

  if (overfull.length === 0) {
    return [];
  }

  const rows = await db.query.skills.findMany({
    columns: { id: true, lessonOrder: true },
    where: { id: { in: overfull.map(({ skill }) => skill.skillId) }, visibility: "public" },
  });

  const orders = new Map(rows.map((row) => [row.id, new Set(row.lessonOrder)]));

  return overfull.flatMap(({ lessons: own, skill }) => {
    const order = orders.get(skill.skillId);
    const ordered = own.filter((lesson) => order?.has(lesson.lessonId)).length;
    return order && ordered < skill.lessons ? [skill.skillId] : [];
  });
}

/**
 * Internal workflow bridge: the goals come from their authorized runs. The shared skills whose
 * courses hold more lessons than one of these plans asks for, and whose order doesn't say yet which
 * of them the plan should take. A private skill keeps its course's order: its lessons come from one
 * learner's or one team's own material, already sized to it.
 */
export async function listSkillsToOrder({
  goalIds,
  skillIds,
}: {
  goalIds: readonly string[];
  /** Only these of the plans' skills, such as the ones a course just got lessons for. */
  skillIds?: readonly string[];
}): Promise<string[]> {
  const plans = await db.query.plans.findMany({
    columns: { graph: true },
    where: { goal: { kind: { ne: "language" } }, goalId: { in: [...goalIds] } },
  });

  const only = skillIds ? new Set(skillIds) : null;
  const unordered = await Promise.all(plans.map((plan) => listUnorderedSkills({ only, plan })));

  return [...new Set(unordered.flat())].toSorted();
}

/**
 * A set of lessons is ordered once: a run that comes after another ordered it, or failed at it for
 * good, finds it taken, since asking again would only pay for the same answer. The run that took it
 * keeps it, so its step can retry.
 */
async function claimLessonSet({
  key,
  skillId,
  workflowRunId,
}: {
  key: string;
  skillId: string;
  workflowRunId: string;
}): Promise<boolean> {
  const { rowCount } = await db
    .update(tables.skills)
    .set({ lessonOrderKey: key, lessonOrderRunId: workflowRunId })
    .where(
      matching.skills({
        OR: [
          { lessonOrderKey: { isNull: true } },
          { lessonOrderKey: { ne: key } },
          { lessonOrderRunId: workflowRunId },
        ],
        id: skillId,
      }),
    );

  return Boolean(rowCount);
}

/** Internal workflow bridge: `skillId` comes from `listSkillsToOrder`. */
export async function saveSkillLessonOrder({
  analytics,
  serviceTier,
  skillId,
  workflowRunId,
}: {
  analytics?: ContentAnalytics;
  serviceTier?: ServiceTier;
  skillId: string;
  workflowRunId: string;
}): Promise<void> {
  const [skill, planned] = await Promise.all([
    db.query.skills.findFirst({
      columns: { description: true, language: true, lessonOrder: true, name: true },
      where: { id: skillId, visibility: "public" },
    }),
    loadPublicLessons({ skillIds: [skillId] }),
  ]);

  if (
    !skill ||
    !(await claimLessonSet({ key: getLessonSetKey(planned), skillId, workflowRunId }))
  ) {
    return;
  }

  const [lessons, chapters] = await Promise.all([
    db.query.lessons.findMany({
      columns: { canDo: true, id: true },
      where: { id: { in: planned.map((lesson) => lesson.lessonId) } },
    }),
    db.query.chapters.findMany({
      columns: { id: true, title: true },
      where: { id: { in: planned.flatMap((lesson) => lesson.chapterId ?? []) } },
    }),
  ]);

  const canDo = new Map(lessons.map((lesson) => [lesson.id, lesson.canDo]));
  const titles = new Map(chapters.map((chapter) => [chapter.id, chapter.title]));

  const { data } = await orderSkillLessons({
    analytics: toContentAnalytics({ analytics, scope: EVERYONE, workflowRunId }),
    chapters: [...Map.groupBy(planned, (lesson) => lesson.chapterId)].map(([chapterId, own]) => ({
      lessons: own.map(({ lessonId, title }) => ({
        canDo: canDo.get(lessonId) ?? "",
        id: lessonId,
        title,
      })),
      title: titles.get(chapterId ?? "") ?? skill.name,
    })),
    language: skill.language,
    serviceTier,
    skill: { description: skill.description, name: skill.name },
  });

  // Lessons ordered before keep their place, so the plans that took them don't change.
  await db
    .update(tables.skills)
    .set({ lessonOrder: [...new Set([...skill.lessonOrder, ...data])] })
    .where(matching.skills({ id: skillId, lessonOrderRunId: workflowRunId }));
}
