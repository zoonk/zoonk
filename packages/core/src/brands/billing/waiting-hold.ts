import "server-only";
import { type BrandHold, type TransactionClient, db, matching, tables } from "@zoonk/db";
import { settleHoldInWrite } from "./charges";
import { findHold, lockHold, placeHolds } from "./holds";

const isTeams = async (client: TransactionClient, organizationId: string) =>
  (await client.$count(
    tables.organizations,
    matching.organizations({ id: organizationId, kind: "teams" }),
  )) > 0;

/**
 * Set aside again for a later run, whatever the limit has left, since its company admitted the goal before. As work on
 * its outline, or each would be one more of the new plans a person has in a day. Null once the company has no plan.
 */
async function holdAgain(
  { heldMicros, organizationId, userId }: BrandHold,
  { goalId, runId }: { goalId: string; runId: string },
): Promise<string | null> {
  const placed = await db.transaction((tx) =>
    placeHolds(tx, {
      asks: [{ id: `${goalId}:${runId}`, micros: heldMicros, work: "outline" }],
      goalId,
      now: new Date(),
      organizationId,
      started: true,
      userId,
    }),
  );

  return placed.status === "held" ? (placed.ids[0] ?? null) : null;
}

/**
 * Internal workflow bridge: the hold this run's calls carry. A company with a public page has one for all the runs of
 * a goal. One of Teams pays for a run that ends with the plan (`isOnceMade`), so each has its own: the first the one
 * its goal was admitted with, and any after it another, or two at once would end each other's. One asked for while the
 * first is still building the plan (`isBeingBuilt`) builds nothing, and has none.
 */
export async function openGoalHold({
  goalId,
  isBeingBuilt = false,
  runId,
}: {
  goalId: string;
  isBeingBuilt?: boolean;
  runId: string;
}): Promise<{ holdId: string | null; isOnceMade: boolean } | null> {
  const first = await findHold({ id: goalId, work: "goal" });

  if (!first) {
    return null;
  }

  if (!(await isTeams(db, first.organizationId))) {
    return { holdId: first.id, isOnceMade: false };
  }

  if (isBeingBuilt) {
    return { holdId: null, isOnceMade: true };
  }

  return {
    holdId: first.settledAt ? await holdAgain(first, { goalId, runId }) : first.id,
    isOnceMade: true,
  };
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
