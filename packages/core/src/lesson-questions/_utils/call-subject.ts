import "server-only";
import { deliverConversationView } from "../../language/conversations/_utils/conversation-access";
import { type LanguageConversationView } from "../../language/conversations/conversation-contract";
import { findOwnedConversation } from "../../language/conversations/get-language-conversation";

/** A finished call as its owner reads its result, with what the row keeps beside it. */
export type CallSubject = {
  call: LanguageConversationView;
  kind: "call";
  language: string;
  targetRegion: string | null;
  usedHelp: boolean;
};

/**
 * Internal: `userId` comes from an authenticated core boundary. Only a finished call whose result
 * its owner can read: not a checkpoint locked without Plus, not a task of a mock still running.
 */
export async function findCallSubject({
  callId,
  userId,
}: {
  callId: string;
  userId: string;
}): Promise<CallSubject | null> {
  const owned = await findOwnedConversation({ conversationId: callId, userId });
  const call = await deliverConversationView({ owned, userId });

  if (!owned || !call || call.status !== "completed" || call.locked || call.runningMockId) {
    return null;
  }

  return {
    call,
    kind: "call",
    language: owned.row.language,
    targetRegion: owned.row.targetRegion,
    usedHelp: owned.row.usedHelp,
  };
}
