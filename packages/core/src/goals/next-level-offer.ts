import "server-only";
import { type Goal, prisma } from "@zoonk/db";
import { CEFR_LEVELS } from "@zoonk/utils/cefr";
import { isJsonObject } from "@zoonk/utils/json";
import { arePhaseChallengesRequired } from "../checkpoints/_utils/phase-challenge-access";
import { LANGUAGE_AIMS, toLanguageAimView } from "../language/aims/language-aims";
import { loadPlanCourse } from "../plans/_utils/plan-course";
import { isPlanFinished } from "../plans/_utils/plan-end";
import { type PathItem, loadPathItems } from "../plans/path/path-items";
import { parsePlanGraph } from "../plans/planner/plan-state";
import { type NextLevelOffer } from "../sets/set-contract";

type OfferInput = { goal: Goal; items: readonly PathItem[]; phaseChallengesRequired: boolean };

/** Every lesson studied or known, and every challenge the goal needs won. */
export function isGoalFinished({ goal, items, phaseChallengesRequired }: OfferInput): boolean {
  const end = {
    goalKind: goal.kind,
    items: items.map((item) => ({ ...item, scheduledFor: null })),
    phaseChallengesRequired,
    targetDate: null,
    today: goal.createdAt,
  };

  return isPlanFinished(end);
}

async function findLevelOffer({
  goal,
  items,
}: Pick<OfferInput, "goal" | "items">): Promise<NextLevelOffer | null> {
  if (goal.kind !== "learn") {
    return null;
  }

  const [course, started] = await Promise.all([
    loadPlanCourse({ goal, items }),
    prisma.goal.findUnique({ select: { id: true }, where: { replacesGoalId: goal.id } }),
  ]);

  return course?.nextLevel
    ? {
        goalId: goal.id,
        kind: "level",
        level: course.nextLevel,
        startedGoalId: started?.id ?? null,
        title: goal.displayName,
      }
    : null;
}

function getAimOffer(goal: Goal): NextLevelOffer | null {
  if (goal.kind !== "language" || !isJsonObject(goal.details)) {
    return null;
  }

  const { details, id: goalId, targetLanguage } = goal;
  const { aim: from } = toLanguageAimView({ details, targetLanguage });

  const to =
    from && LANGUAGE_AIMS.find((aim) => CEFR_LEVELS.indexOf(aim) > CEFR_LEVELS.indexOf(from));

  return from && to ? { from, goalId, kind: "aim", to } : null;
}

async function findRelatedOffer(goal: Goal): Promise<NextLevelOffer | null> {
  const plan = await prisma.plan.findUnique({
    select: { graph: true },
    where: { goalId: goal.id },
  });

  const { skills } = parsePlanGraph(plan?.graph);
  const courseIds = [...new Set(skills.flatMap((skill) => skill.courseIds ?? []))];
  const related = courseIds.filter((id) => id !== goal.primaryCourseId);

  const rows =
    related.length > 0
      ? await prisma.course.findMany({
          select: { id: true, organization: { select: { slug: true } }, slug: true, title: true },
          where: { id: { in: related }, isPublished: true, visibility: "public" },
        })
      : [];

  const courses = related.flatMap((courseId) => {
    const row = rows.find((course) => course.id === courseId);
    const brandSlug = row?.organization?.slug;

    return row && brandSlug
      ? [{ brandSlug, courseId, courseSlug: row.slug, title: row.title }]
      : [];
  });

  return courses.length > 0 ? { courses, goalId: goal.id, kind: "related" } : null;
}

/** Where a goal goes on once it's finished; null until then. The caller authorized the goal. */
export async function getNextLevelOffer(input: OfferInput): Promise<NextLevelOffer | null> {
  if (!isGoalFinished(input)) {
    return null;
  }

  const { goal } = input;
  return (await findLevelOffer(input)) ?? getAimOffer(goal) ?? findRelatedOffer(goal);
}

/** Reads the goal fresh, for the story of the activity that finished it. */
export async function loadNextLevelOffer(goalId: string): Promise<NextLevelOffer | null> {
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
