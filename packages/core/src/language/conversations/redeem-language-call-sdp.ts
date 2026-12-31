import "server-only";
import { getEntitlementViewer } from "../../entitlements/_utils/entitlement-viewer";
import {
  type RedeemLiveCallSdpInput,
  type RedeemLiveCallSdpResult,
  redeemLiveCallSdp,
} from "../../live-calls/redeem-live-call-sdp";
import { pauseClock } from "../../skill-tests/pause-clock";
import { isOurFailure } from "./_utils/is-our-failure";
import { getLanguageCallOwner } from "./_utils/language-call-owner";

/** `hearCall` is null where no skill test's call can start. */
export async function redeemLanguageCallSdp({
  conversationId,
  ...input
}: Pick<RedeemLiveCallSdpInput, "connectionId" | "input" | "providers"> &
  Required<Pick<RedeemLiveCallSdpInput, "hearCall">> & {
    conversationId: string;
  }): Promise<RedeemLiveCallSdpResult> {
  const viewer = await getEntitlementViewer();

  if (!viewer) {
    return { status: "unauthorized" };
  }

  const owner = getLanguageCallOwner({ conversationId, viewer });
  const since = new Date();
  const result = await redeemLiveCallSdp({ ...input, owner, viewer });

  if (
    result.status === "callsPaused" ||
    (result.status === "retryable" && isOurFailure(result.error))
  ) {
    await pauseClock({ conversationId, since, userId: viewer.userId });
  }

  return result;
}
