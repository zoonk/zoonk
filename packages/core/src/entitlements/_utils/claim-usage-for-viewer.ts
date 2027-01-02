import { type UsageKind } from "@zoonk/db";
import { unchanged, writeLearnerChange } from "../../learner/_utils/write-learner-change";
import { type UsageDecision } from "../contract";
import { claimUsageInTransaction } from "./claim-usage-in-transaction";
import { type EntitlementViewer } from "./entitlement-viewer";
import { type ClaimSubject } from "./find-sponsor";
import { lockUsageForViewer } from "./usage-lock";

type ClaimInput = {
  costMicros?: number;
  tutorRevision?: number;
  generated: boolean;
  preparing?: boolean;
  kind: UsageKind;
  now: Date;
  subject?: ClaimSubject;
  targetId: string;
  viewer: EntitlementViewer;
};

/** Retries of a used target are free; claims acquire the learner's lock before the usage lock. */
export async function claimUsageForViewer(input: ClaimInput): Promise<UsageDecision> {
  const claim = await claimUsageRecordForViewer(input);
  return claim.decision;
}

/** `recorded` is false when the target was already claimed, so only the first request does the work. */
export function claimUsageRecordForViewer({
  costMicros,
  tutorRevision,
  generated,
  preparing = false,
  kind,
  now,
  subject,
  targetId,
  viewer,
}: ClaimInput): Promise<{ decision: UsageDecision; recorded: boolean }> {
  return writeLearnerChange({ userId: viewer.userId }, async (transaction) => {
    await lockUsageForViewer({ transaction, userId: viewer.userId });

    const claim = await claimUsageInTransaction({
      costMicros,
      generated,
      kind,
      now,
      preparing,
      subject,
      targetId,
      transaction,
      tutorRevision,
      viewer,
    });

    const { decision, recorded } = claim;
    const result = { decision, recorded };

    // Asked again, the company they work for can set money aside again, which is written though the claim isn't.
    const isHeld = viewer.payerId && decision.status === "allowed" && decision.holdId;
    return recorded || isHeld ? result : unchanged(result);
  });
}
