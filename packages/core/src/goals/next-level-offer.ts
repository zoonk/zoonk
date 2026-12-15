import "server-only";
import { type Goal, prisma } from "@zoonk/db";
import { CEFR_LEVELS } from "@zoonk/utils/cefr";
import { isJsonObject } from "@zoonk/utils/json";
import { arePhaseChallengesRequired } from "../checkpoints/_utils/phase-challenge-access";
import { LANGUAGE_AIMS, toLanguageAimView } from "../language/aims/language-aims";
import { loadPlanCourse } from "../plans/_utils/plan-course";
import { type PathItem, loadPathItems } from "../plans/path/path-items";
import { isPathFinished } from "../plans/path/path-progress";
import { type PlanGraph, parsePlanGraph } from "../plans/path/plan-state";
import { type PathNextLevelOffer } from "./next-level-offer-contract";

type OfferInput = {
  goal: Goal;
  graph?: PlanGraph;
  items: readonly PathItem[];
  phaseChallengesRequired: boolean;
  planCourse?: ReturnType<typeof loadPlanCourse>;
};

type Field = Awaited<ReturnType<typeof loadPlanCourse>>["field"];

async function findLearnOffer({
  goal,
  graph,
  items,
  planCourse,
}: OfferInput): Promise<PathNextLevelOffer | null> {
  const [{ course, field }, started] = await Promise.all([
    planCourse ?? loadPlanCourse({ goal, items }),
    prisma.goal.findUnique({ select: { id: true }, where: { replacesGoalId: goal.id } }),
  ]);

  if (!course?.nextLevel) {
    return findRelatedOffer({ field, goal, graph });
  }

  return {
    ...(field && { field }),
    goalId: goal.id,
    kind: "level",
    level: course.nextLevel,
    startedGoalId: started?.id ?? null,
    title: goal.displayName,
  };
}

function getAimOffer(goal: Goal): PathNextLevelOffer | null {
  if (goal.kind !== "language" || !isJsonObject(goal.details)) {
    return null;
  }

  const { details, id: goalId, targetLanguage } = goal;
  const { aim: from } = toLanguageAimView({ details, targetLanguage });

  const to =
    from && LANGUAGE_AIMS.find((aim) => CEFR_LEVELS.indexOf(aim) > CEFR_LEVELS.indexOf(from));

  return from && to ? { from, goalId, kind: "aim", to } : null;
}

async function loadGraph(goalId: string) {
  const plan = await prisma.plan.findUnique({ select: { graph: true }, where: { goalId } });

  return parsePlanGraph(plan?.graph);
}

async function findRelatedOffer({
  goal,
  graph,
  field,
}: Pick<OfferInput, "goal" | "graph"> & { field?: Field }): Promise<PathNextLevelOffer | null> {
  const { skills } = graph ?? (await loadGraph(goal.id));
  const courseIds = [...new Set(skills.flatMap((skill) => skill.courseIds ?? []))];
  const related = courseIds.filter((id) => id !== goal.primaryCourseId);

  const rows =
    related.length > 0
      ? await prisma.course.findMany({
          select: { id: true, organization: { select: { slug: true } }, slug: true, title: true },
          where: { id: { in: related }, isPublished: true, visibility: "public" },
        })
      : [];

  const others = related.flatMap((courseId) => {
    const row = rows.find((course) => course.id === courseId);
    const brandSlug = row?.organization?.slug;

    return row && brandSlug
      ? [{ brandSlug, courseId, courseSlug: row.slug, title: row.title }]
      : [];
  });

  const courses = field ? [field, ...others] : others;
  return courses.length > 0 ? { courses, goalId: goal.id, kind: "related" } : null;
}

/** Where a goal goes on once it's finished; null until then. The caller authorized the goal. */
export async function getNextLevelOffer(input: OfferInput): Promise<PathNextLevelOffer | null> {
  if (!isPathFinished(input)) {
    return null;
  }

  const { goal } = input;

  return goal.kind === "learn"
    ? findLearnOffer(input)
    : (getAimOffer(goal) ?? findRelatedOffer(input));
}

/** Reads the goal fresh, for the story of the activity that finished it. */
export async function loadNextLevelOffer(goalId: string): Promise<PathNextLevelOffer | null> {
  const [goal, items] = await Promise.all([
    prisma.goal.findUnique({ where: { id: goalId } }),
    loadPathItems({ goalId }),
  ]);

  if (!goal || !items) {
    return null;
  }

  const phaseChallengesRequired = await arePhaseChallengesRequired({
    goalKind: goal.kind,
    userId: goal.userId,
  });

  return getNextLevelOffer({ goal, items, phaseChallengesRequired });
}
