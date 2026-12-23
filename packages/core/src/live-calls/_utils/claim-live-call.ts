import { type EntitlementViewer } from "../../entitlements/_utils/entitlement-viewer";
import { lockUsageForViewer } from "../../entitlements/_utils/usage-lock";
import { unchanged, writeLearnerChange } from "../../learner/_utils/write-learner-change";
import { type LiveCallReservationResult } from "../live-call-contract";
import { type LiveCallOwner } from "../live-call-owner";
import { type LiveCallProvider } from "./live-call-provider";
import { refreshLiveCallViewer } from "./live-call-viewer";
import { reserveLiveCall } from "./reserve-live-call";

export async function claimLiveCall(input: {
  now: Date;
  owner: LiveCallOwner<unknown>;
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
