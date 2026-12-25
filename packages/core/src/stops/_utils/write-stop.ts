import "server-only";
import { type Goal, type TransactionClient, eq, foundRow, tables } from "@zoonk/db";
import { getActivityDay } from "../../learner/_utils/activity-day";
import { studyGoalAt } from "../../learner/_utils/goal-time-zone";
import { findOwnedGoal } from "../../learner/_utils/owned-goal";
import { unchanged, writeLearnerChange } from "../../learner/_utils/write-learner-change";
import { loadGoalNext } from "./goal-agenda";
import { type PathFacts } from "./path-facts";

/** Recheck the preview after waiting for the plan and learner. Only a successful start moves the goal. */
export function writeStop<T extends { status: string }>(
  {
    changesPath = false,
    facts,
    goal,
    timeZone,
  }: {
    /** The write changes what's left on the path, so a refresh being worked out starts again. */
    changesPath?: boolean;
    facts: PathFacts;
    goal: Goal;
    timeZone?: string;
  },
  write: (tx: TransactionClient, locked: Goal) => Promise<T | null>,
) {
  const { userId } = goal;

  return writeLearnerChange<T, { status: "stale" }>(
    changesPath
      ? { goalIds: [goal.id], planInputs: true, userId }
      : { lockPlanIds: [facts.planId], userId },
    async (tx) => {
      const current = await tx.query.goals.findFirst({
        where: { id: goal.id, status: "active", userId },
      });

      if (!current || current.examBlueprintId !== goal.examBlueprintId) {
        return unchanged({ status: "stale" });
      }

      const now = new Date();
      const locked = await studyGoalAt({ client: tx, goal: current, now, timeZone });
      const today = getActivityDay({ finishedAt: now, goal: locked });

      if (locked.timezone !== goal.timezone || today.getTime() !== facts.today.getTime()) {
        return unchanged({ status: "stale" });
      }

      const result = await write(tx, locked);

      if (!result) {
        return unchanged({ status: "stale" });
      }

      if (result.status === "started" && locked.timezone !== current.timezone) {
        foundRow(
          await tx
            .update(tables.goals)
            .set({ timezone: locked.timezone })
            .where(eq(tables.goals.id, goal.id))
            .returning({ id: tables.goals.id }),
        );
      }

      return result;
    },
  );
}

export async function changedStop({ goalId, timeZone }: { goalId: string; timeZone?: string }) {
  const owned = await findOwnedGoal(goalId);

  if (owned.status !== "ready") {
    return owned;
  }

  if (owned.goal.status !== "active") {
    return { status: "goalNotActive" as const };
  }

  const now = new Date();
  const goal = await studyGoalAt({ goal: owned.goal, now, timeZone });
  const next = await loadGoalNext({ goal, now });
  return next ? { next, status: "changed" as const } : { status: "notFound" as const };
}
