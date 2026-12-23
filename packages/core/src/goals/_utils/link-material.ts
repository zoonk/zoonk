import "server-only";
import { type TransactionClient } from "@zoonk/db";
import { linkGoalSources } from "../../library/sources/link-goal-sources";
import { findOwnSources } from "../../library/sources/own-sources";

/** What resolves is linked: material that no longer names one of the learner's uploads is left out. */
export async function linkMaterial(
  tx: TransactionClient,
  {
    goalId,
    organizationId,
    sourceIds,
    userId,
  }: {
    goalId: string;
    organizationId: string | null;
    sourceIds: readonly string[];
    userId: string;
  },
): Promise<void> {
  const uploads = await findOwnSources({
    db: tx,
    organizationId,
    origin: "upload",
    sourceIds,
    userId,
  });

  await linkGoalSources(tx, { goalId, origin: "upload", sourceIds: uploads.resolved, userId });
}
