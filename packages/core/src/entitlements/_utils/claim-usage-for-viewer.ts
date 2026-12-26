import { type UsageKind } from "@zoonk/db";
import { type LiveCallProvider } from "../../language/conversations/_utils/live-call-provider";
import { type LiveCallReservationResult } from "../../language/conversations/live-call-contract";
import { unchanged, writeLearnerChange } from "../../learner/_utils/write-learner-change";
import { type UsageDecision } from "../contract";
import { claimUsageInTransaction } from "./claim-usage-in-transaction";
import { type EntitlementViewer } from "./entitlement-viewer";
import { type ClaimSubject } from "./find-sponsor";
import { refreshLiveCallViewer } from "./live-call-viewer";
import { reserveLiveCall } from "./reserve-live-call";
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

    const result = { decision: claim.decision, recorded: claim.recorded };
    return claim.recorded ? result : unchanged(result);
  });
}

export async function claimLiveCallUsageForViewer(input: {
  conversationId: string;
  now: Date;
  provider: LiveCallProvider;
  viewer: EntitlementViewer;
}): Promise<LiveCallReservationResult> {
  return writeLearnerChange<LiveCallReservationResult>(
    { userId: input.viewer.userId },
    async (transaction) => {
      await lockUsageForViewer({ transaction, userId: input.viewer.userId });

      const viewer = await refreshLiveCallViewer({
        isGuest: input.viewer.isGuest,
        now: input.now,
        transaction,
        userId: input.viewer.userId,
      });

      if (!viewer) {
        return unchanged({ status: "unauthorized" as const });
      }

      const result = await reserveLiveCall({ ...input, transaction, viewer });
      return result.status === "reserved" ? result : unchanged(result);
    },
  );
}
