import "server-only";
import { getEntitlementViewer } from "../../entitlements/_utils/entitlement-viewer";
import { type ConnectLiveCallInput, connectLiveCall } from "../../live-calls/connect-live-call";
import { type LiveCallRefusal } from "../../live-calls/live-call-contract";
import { type StudyBlockRefusal, getLanguageCallOwner } from "./_utils/language-call-owner";
import { type LanguageConversationSetup } from "./conversation-contract";

export type ConnectLanguageConversationResult =
  | Exclude<LiveCallRefusal, { status: "callInProgress" }>
  | StudyBlockRefusal
  | { connectionId: string; conversationId: string; status: "callInProgress" }
  | { setup: LanguageConversationSetup; status: "ready" };

/** The deadline scheduler must start before returning the reservation; failure ends the reservation. */
export async function connectLanguageConversation({
  conversationId,
  ...input
}: Pick<ConnectLiveCallInput, "providers" | "scheduleDeadline" | "takeover"> & {
  conversationId: string;
}): Promise<ConnectLanguageConversationResult> {
  const viewer = await getEntitlementViewer();

  if (!viewer) {
    return { status: "unauthorized" };
  }

  const owner = getLanguageCallOwner({ conversationId, viewer });
  const result = await connectLiveCall({ ...input, owner, viewer });

  if (result.status === "callInProgress") {
    const { connectionId, owner: elsewhere, status } = result;
    return { connectionId, conversationId: elsewhere.id, status };
  }

  if (result.status !== "ready") {
    return result;
  }

  const { connectionId } = result.setup;
  const sessionUrl = `/v1/language-conversations/${conversationId}/calls/${connectionId}/sdp`;
  return { setup: { ...result.setup, sessionUrl }, status: "ready" };
}
