import "server-only";
import { hasActiveSubscription } from "../../../auth/subscription";
import { type LanguageConversationView } from "../conversation-contract";
import { isPlusOnlyLiveCall } from "./live-call-plus";

export async function withConversationAccess(
  conversation: LanguageConversationView | null,
  studyBlockId?: string | null,
) {
  if (!conversation) {
    return null;
  }

  const locked =
    isPlusOnlyLiveCall({ ...conversation, studyBlockId }) &&
    (conversation.status === "ready" || conversation.kind === "checkpoint") &&
    !(await hasActiveSubscription());

  return { ...conversation, locked };
}
