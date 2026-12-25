import "server-only";
import { db } from "@zoonk/db";

const NOTICE_GOALS_PAGE = 50;

/** Workflow bridge for the workflows that read notices. */
export async function listNoticeGoals({
  after,
  examBlueprintId,
  exceptGoalId,
}: {
  after: string | null;
  examBlueprintId: string;
  exceptGoalId: string | null;
}): Promise<{ goalIds: string[]; next: string | null }> {
  const goals = await db.query.goals.findMany({
    columns: { id: true },
    limit: NOTICE_GOALS_PAGE,
    orderBy: { id: "asc" },
    where: {
      examBlueprintId,
      kind: "exam",
      plan: true,
      status: "active",
      ...((after || exceptGoalId) && {
        id: { ...(after && { gt: after }), ...(exceptGoalId && { ne: exceptGoalId }) },
      }),
    },
  });

  const goalIds = goals.map((goal) => goal.id);

  return { goalIds, next: goalIds.length === NOTICE_GOALS_PAGE ? (goalIds.at(-1) ?? null) : null };
}

export async function listNoticeRepairBlueprints(after: string | null): Promise<string[]> {
  const rows = await db.query.examBlueprints.findMany({
    columns: { id: true },
    limit: NOTICE_GOALS_PAGE,
    orderBy: { id: "asc" },
    where: {
      ...(after && { id: { gt: after } }),
      OR: [{ skillGraphs: true }, { goals: { kind: "exam", plan: true, status: "active" } }],
    },
  });

  return rows.map((row) => row.id);
}
