import "server-only";
import { type Goal, type TransactionClient, and } from "@zoonk/db";

type Candidate = Pick<Goal, "createdAt" | "id" | "kind" | "status" | "updatedAt">;

export function isListedGoal(goal: Pick<Goal, "kind" | "status">) {
  return goal.status !== "archived" && !(goal.kind === "explain" && goal.status === "completed");
}

function byPriority(a: Candidate, b: Candidate) {
  const priority = { active: 0, archived: 3, completed: 2, paused: 1 };
  const status = priority[a.status] - priority[b.status];

  const date =
    a.status === "active"
      ? a.createdAt.getTime() - b.createdAt.getTime()
      : b.updatedAt.getTime() - a.updatedAt.getTime();

  return status || date || a.id.localeCompare(b.id);
}

export function currentGoal<T extends Candidate>({
  activeGoalId,
  goals,
}: {
  activeGoalId?: string | null;
  goals: readonly T[];
}): T | null {
  if (activeGoalId) {
    const selected = goals.find((goal) => goal.id === activeGoalId);

    if (!selected || isListedGoal(selected)) {
      return selected ?? null;
    }
  }

  return (
    goals
      .filter((goal) => goal.kind !== "explain" && goal.status !== "archived")
      .toSorted(byPriority)[0] ?? null
  );
}

export async function fallbackGoalId(
  db: TransactionClient,
  userId: string,
  organizationId?: string,
) {
  const goals = await db.orm.public.Goal.where((row) =>
    and(row.kind.neq("explain"), row.status.neq("archived"), row.userId.eq(userId)),
  )
    .with((query) => organizationId !== undefined && query.where({ organizationId }))
    .select("createdAt", "id", "kind", "status", "updatedAt")
    .all();

  return currentGoal({ goals })?.id ?? null;
}
