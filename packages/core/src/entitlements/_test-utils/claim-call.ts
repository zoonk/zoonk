import { randomUUID } from "node:crypto";
import { writeLearnerChange } from "../../learner/_utils/write-learner-change";
import { claimUsageInTransaction } from "../_utils/claim-usage-in-transaction";
import { getEntitlementViewer } from "../_utils/entitlement-viewer";
import { lockUsageForViewer } from "../_utils/usage-lock";

export async function claimCall({
  seconds,
  targetId = randomUUID(),
}: {
  seconds: number;
  targetId?: string;
}) {
  const viewer = await getEntitlementViewer();

  if (!viewer) {
    throw new Error("Expected a signed-in learner");
  }

  return writeLearnerChange({ userId: viewer.userId }, async (transaction) => {
    await lockUsageForViewer({ transaction, userId: viewer.userId });

    const { decision } = await claimUsageInTransaction({
      generated: false,
      kind: "conversation",
      now: new Date(),
      seconds,
      targetId,
      transaction,
      viewer,
    });

    return decision;
  });
}
