import "server-only";
import { db, eq, tables } from "@zoonk/db";
import { isJsonObject } from "@zoonk/utils/json";
import { isPlacementAhead } from "../../view-models/onboarding/onboarding-steps";
import { unchanged, writeLearnerChange } from "../_utils/write-learner-change";

/** Internal workflow bridge: a rebuilt goal needs questions only while its learner still wants placement. */
export async function requestGoalPlacement(goalId: string): Promise<boolean> {
  const goal = await db.query.goals.findFirst({ where: { id: goalId } });

  if (!goal) {
    return false;
  }

  return writeLearnerChange(
    { goalIds: [goalId], planInputs: true, userId: goal.userId },
    async (tx) => {
      const current = await tx.query.goals.findFirst({ where: { id: goalId } });

      if (
        !current ||
        current.status !== "active" ||
        !isPlacementAhead(isJsonObject(current.details) ? current.details : {})
      ) {
        return unchanged(false);
      }

      const changed = await tx
        .update(tables.plans)
        .set({ placementPreparedAt: null })
        .where(eq(tables.plans.goalId, goalId));

      return changed.rowCount ? true : unchanged(false);
    },
  );
}
