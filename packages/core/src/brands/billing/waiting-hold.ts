import "server-only";
import { type TransactionClient, db, matching, tables } from "@zoonk/db";
import { settleHoldInWrite } from "./charges";
import { changeHold, findHold, lockHold } from "./holds";

const isTeams = async (client: TransactionClient, organizationId: string) =>
  (await client.$count(
    tables.organizations,
    matching.organizations({ id: organizationId, kind: "teams" }),
  )) > 0;

/**
 * Internal workflow bridge: the hold a goal's calls carry, one for all its runs. `isOnceMade` when its company pays only
 * for a run that ends with the plan. Each run waits for its own, so a plan built before never pays for a later one.
 */
export async function openGoalHold(
  goalId: string,
): Promise<{ holdId: string; isOnceMade: boolean } | null> {
  const hold = await findHold({ id: goalId, work: "goal" });

  if (!hold) {
    return null;
  }

  const isOnceMade = await isTeams(db, hold.organizationId);

  if (isOnceMade && !hold.onceMade) {
    await db.transaction(async (tx) =>
      changeHold(tx, {
        hold: await lockHold(tx, hold.id),
        values: { onceMade: true, settledMicros: null },
      }),
    );
  }

  return { holdId: hold.id, isOnceMade };
}

/** Internal workflow bridge: a company with a public page keeps its hold, which ends by itself after a day. */
export async function endOutlineHold(holdId: string, outcome: { isMade: boolean }): Promise<void> {
  await db.transaction(async (tx) => {
    const { organizationId } = await lockHold(tx, holdId);

    if (await isTeams(tx, organizationId)) {
      await settleHoldInWrite(tx, holdId, outcome);
    }
  });
}
