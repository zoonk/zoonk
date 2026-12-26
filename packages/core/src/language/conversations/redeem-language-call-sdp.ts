import "server-only";
import { getEntitlementViewer } from "../../entitlements/_utils/entitlement-viewer";
import {
  type RedeemLiveCallSdpInput,
  type RedeemLiveCallSdpResult,
  redeemLiveCallSdp,
} from "../../live-calls/redeem-live-call-sdp";
import { getLanguageCallOwner } from "./_utils/language-call-owner";

export async function redeemLanguageCallSdp({
  conversationId,
  ...input
}: Pick<RedeemLiveCallSdpInput, "connectionId" | "input" | "providers"> & {
  conversationId: string;
}): Promise<RedeemLiveCallSdpResult> {
  const viewer = await getEntitlementViewer();

  if (!viewer) {
    return { status: "unauthorized" };
  }

  const owner = getLanguageCallOwner({ conversationId, viewer });
  return redeemLiveCallSdp({ ...input, owner, viewer });
}
