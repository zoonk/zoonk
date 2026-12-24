import "server-only";
import { requireAdminRouteAccess } from "@/lib/admin-guard";
import { type PlanItemStatus, prisma } from "@zoonk/db";

const RECENT_PLAN_CHANGES = 20;

/** A skipped lesson leaves the learner's counts, so it leaves these. */
const PLANNED_STATUSES: PlanItemStatus[] = ["done", "testedOut", "todo"];

/** The stage of a plan's first item still to do, with its lessons in order; null once none is left. */
async function findCurrentStage(planId: string) {
  const next = await prisma.planItem.findFirst({
    orderBy: { position: "asc" },
    select: { id: true, stage: true, titleSnapshot: true },
    where: { planId, status: "todo" },
  });

  if (!next || next.stage === null) {
    return null;
  }

  const lessons = await prisma.planItem.findMany({
    orderBy: { position: "asc" },
    select: { id: true, status: true },
    where: { kind: "lesson", planId, stage: next.stage, status: { in: PLANNED_STATUSES } },
  });

  return { lessons, nextId: next.id, title: next.titleSnapshot };
}

export async function listUserGoals(userId: string) {
  "use cache: private";
  await requireAdminRouteAccess();

  const goals = await prisma.goal.findMany({
    include: {
      examBlueprint: { select: { id: true, name: true } },
      plan: {
        include: { changes: { orderBy: { createdAt: "desc" }, take: RECENT_PLAN_CHANGES } },
        omit: { graph: true, settings: true },
      },
      primaryCourse: { select: { id: true, title: true } },
    },
    orderBy: { createdAt: "desc" },
    where: { userId },
  });

  const planIds = goals.flatMap((goal) => (goal.plan ? [goal.plan.id] : []));

  // Counted for these plans only: a relation `_count` would count every plan's items.
  const itemCounts = await prisma.planItem.groupBy({
    _count: { id: true },
    by: ["planId", "status"],
    where: { kind: "lesson", planId: { in: planIds } },
  });

  const countItems = (planId: string, statuses: readonly string[]) =>
    itemCounts
      .filter((row) => row.planId === planId && statuses.includes(row.status))
      .reduce((total, row) => total + row._count.id, 0);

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
