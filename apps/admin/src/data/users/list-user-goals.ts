import "server-only";
import { requireAdminRouteAccess } from "@/lib/admin-guard";
import { type PlanItemStatus, and, prisma } from "@zoonk/db";

const RECENT_PLAN_CHANGES = 20;

/** A skipped lesson leaves the learner's counts, so it leaves these. */
const PLANNED_STATUSES: PlanItemStatus[] = ["done", "testedOut", "todo"];

/** The stage of a plan's first item still to do, with its lessons in order; null once none is left. */
async function findCurrentStage(planId: string) {
  const next = await prisma.orm.public.PlanItem.where({ planId, status: "todo" })
    .orderBy((row) => row.position.asc())
    .select("id", "stage", "titleSnapshot")
    .first();

  if (!next || next.stage === null) {
    return null;
  }

  const lessons = await prisma.orm.public.PlanItem.where((row) =>
    and(
      row.kind.eq("lesson"),
      row.planId.eq(planId),
      row.stage.eq(next.stage),
      row.status.in(PLANNED_STATUSES),
    ),
  )
    .orderBy((row) => row.position.asc())
    .select("id", "status")
    .all();

  return { lessons, nextId: next.id, title: next.titleSnapshot };
}

export async function listUserGoals(userId: string) {
  "use cache: private";
  await requireAdminRouteAccess();

  const goals = await prisma.orm.public.Goal.where({ userId })
    .orderBy((goal) => goal.createdAt.desc())
    .include("examBlueprint", (exam) => exam.select("id", "name"))
    .include("plan", (plan) =>
      plan
        .select("id", "version")
        .include("changes", (changes) =>
          changes.orderBy((change) => change.createdAt.desc()).limit(RECENT_PLAN_CHANGES),
        ),
    )
    .include("primaryCourse", (course) => course.select("id", "title"))
    .all();

  const planIds = goals.flatMap((goal) => (goal.plan ? [goal.plan.id] : []));

  const itemCounts = await prisma.orm.public.PlanItem.where({ kind: "lesson" })
    .where((item) => item.planId.in(planIds))
    .groupBy("planId", "status")
    .aggregate((aggregate) => ({ count: aggregate.count() }));

  const countItems = (planId: string, statuses: readonly string[]) =>
    itemCounts
      .filter((row) => row.planId === planId && statuses.includes(row.status))
      .reduce((total, row) => total + row.count, 0);

  const currentStages = new Map(
    await Promise.all(
      planIds.map(async (planId) => [planId, await findCurrentStage(planId)] as const),
    ),
  );

  return goals.map((goal) => ({
    ...goal,
    currentStage: goal.plan ? (currentStages.get(goal.plan.id) ?? null) : null,
    /** Studied, or found known by a test: what the learner's own measure counts. */
    lessonsDone: goal.plan ? countItems(goal.plan.id, ["done", "testedOut"]) : 0,
    lessonsTotal: goal.plan ? countItems(goal.plan.id, PLANNED_STATUSES) : 0,
  }));
}

export type UserGoal = Awaited<ReturnType<typeof listUserGoals>>[number];
