import "server-only";
import { type ServiceTier } from "@zoonk/ai/provider-options";
import { orderSkillLessons } from "@zoonk/ai/tasks/curriculum/skill-lesson-order";
import { db, eq, tables } from "@zoonk/db";
import { loadSkillLessons } from "../../plans/_utils/planner-lessons";
import { parsePlanGraph } from "../../plans/path/plan-state";
import { SPARE_LESSONS } from "../../plans/path/topic-lessons";
import { type ContentAnalytics, toContentAnalytics } from "../generation/content-analytics";
import { LIBRARY_BANK } from "../items/question-bank";
import { EVERYONE } from "../private-to";

/** The Library's lessons for each skill, whatever the plan: what every learner can be given. */
function loadPublicLessons(skillIds: string[]) {
  return loadSkillLessons({
    bank: LIBRARY_BANK,
    goal: { examBlueprintId: null, kind: "learn", language: "" },
    skillIds,
    userId: null,
  });
}

/** The least and the most lessons these goals' plans ask of each skill a course doesn't outline. */
async function loadAskedSizes({
  goalIds,
  skillIds,
}: {
  goalIds: readonly string[];
  skillIds?: readonly string[];
}) {
  const plans = await db.query.plans.findMany({
    columns: { graph: true },
    where: { goal: { kind: { ne: "language" } }, goalId: { in: [...goalIds] } },
  });

  const only = skillIds && new Set(skillIds);
  const sizes = new Map<string, { least: number; most: number }>();

  for (const { lessons, outlined, skillId } of plans.flatMap(
    (plan) => parsePlanGraph(plan.graph).skills,
  )) {
    if (!outlined && (!only || only.has(skillId))) {
      const { least = lessons, most = lessons } = sizes.get(skillId) ?? {};
      sizes.set(skillId, { least: Math.min(least, lessons), most: Math.max(most, lessons) });
    }
  }

  return sizes;
}

/**
 * Internal workflow bridge: the goals come from their authorized runs. The shared skills whose
 * courses hold more lessons than one of these plans asks for, and whose order doesn't say yet which
 * of them the plan should take. A private skill keeps its course's order: its lessons come from one
 * learner's or one team's own material, already sized to it.
 */
export async function listSkillsToOrder(input: {
  goalIds: readonly string[];
  /** Only these of the plans' skills, such as the ones a course just got lessons for. */
  skillIds?: readonly string[];
}): Promise<string[]> {
  const sizes = await loadAskedSizes(input);

  if (sizes.size === 0) {
    return [];
  }

  const skills = await db.query.skills.findMany({
    columns: { id: true, lessonOrder: true },
    orderBy: { id: "asc" },
    where: { id: { in: [...sizes.keys()] }, visibility: "public" },
  });

  const lessons = await loadPublicLessons(skills.map((skill) => skill.id));

  const held = Map.groupBy(
    lessons.flatMap(({ lessonId, skillIds }) => skillIds.map((skillId) => ({ lessonId, skillId }))),
    ({ skillId }) => skillId,
  );

  return skills.flatMap(({ id, lessonOrder }) => {
    const { least, most } = sizes.get(id) ?? { least: 0, most: 0 };
    const own = new Set(held.get(id)?.map(({ lessonId }) => lessonId));
    const ordered = lessonOrder.filter((lessonId) => own.has(lessonId)).length;

    return own.size > least + SPARE_LESSONS && ordered < Math.min(most, own.size) ? [id] : [];
  });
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
      columns: { description: true, language: true, name: true },
      where: { id: skillId, visibility: "public" },
    }),
    loadPublicLessons([skillId]),
  ]);

  if (!skill || planned.length === 0) {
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

  await db.update(tables.skills).set({ lessonOrder: data }).where(eq(tables.skills.id, skillId));
}
