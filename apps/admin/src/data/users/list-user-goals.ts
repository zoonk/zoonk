import "server-only";
import { requireAdminRouteAccess } from "@/lib/admin-guard";
import { type PlanItemStatus, count, db, matching, tables } from "@zoonk/db";

const RECENT_PLAN_CHANGES = 20;

/** A skipped lesson leaves the learner's counts, so it leaves these. */
const PLANNED_STATUSES: PlanItemStatus[] = ["done", "testedOut", "todo"];

/** The stage of a plan's first item still to do, with its lessons in order; null once none is left. */
async function findCurrentStage(planId: string) {
  const next = await db.query.planItems.findFirst({
    columns: { id: true, stage: true, titleSnapshot: true },
    orderBy: { position: "asc" },
    where: { planId, status: "todo" },
  });

  if (!next || next.stage === null) {
    return null;
  }

  const lessons = await db.query.planItems.findMany({
    columns: { id: true, status: true },
    orderBy: { position: "asc" },
    where: { kind: "lesson", planId, stage: next.stage, status: { in: [...PLANNED_STATUSES] } },
  });

  return { lessons, nextId: next.id, title: next.titleSnapshot };
}

export async function listUserGoals(userId: string) {
  "use cache: private";
  await requireAdminRouteAccess();

  const goals = await db.query.goals.findMany({
    orderBy: { createdAt: "desc" },
    where: { userId },
    with: {
      examBlueprint: { columns: { id: true, name: true } },
      plan: {
        columns: { graph: false, settings: false },
        with: { changes: { limit: RECENT_PLAN_CHANGES, orderBy: { createdAt: "desc" } } },
      },
      primaryCourse: { columns: { id: true, title: true } },
    },
  });

  const planIds = goals.flatMap((goal) => (goal.plan ? [goal.plan.id] : []));

  // Counted for these plans only: a relation `totals` would count every plan's items.
  const itemCounts = await db
    .select({ planId: tables.planItems.planId, status: tables.planItems.status, total: count() })
    .from(tables.planItems)
    .where(matching.planItems({ kind: "lesson", planId: { in: planIds } }))
    .groupBy(tables.planItems.planId, tables.planItems.status);

  const countItems = (planId: string, statuses: readonly string[]) =>
    itemCounts
      .filter((row) => row.planId === planId && statuses.includes(row.status))
      .reduce((total, row) => total + row.total, 0);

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
