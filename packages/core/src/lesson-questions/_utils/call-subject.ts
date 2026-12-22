import "server-only";
import { deliverConversationView } from "../../language/conversations/_utils/conversation-access";
import { type LanguageConversationView } from "../../language/conversations/conversation-contract";
import { findOwnedConversation } from "../../language/conversations/get-language-conversation";
import { type LearnerScope } from "../../learner/_utils/learner-scope";

/** A finished call as its owner reads its result, with what the row keeps beside it. */
export type CallSubject = {
  call: LanguageConversationView;
  kind: "call";
  language: string;
  targetRegion: string | null;
};

/**
 * Internal: `learner` comes from an authenticated core boundary. Only a finished call whose result
 * its owner can read: not a checkpoint locked without Plus, not a task of a mock still running.
 */
export async function findCallSubject({
  callId,
  learner,
}: {
  callId: string;
  learner: LearnerScope;
}): Promise<CallSubject | null> {
  const owned = await findOwnedConversation({ conversationId: callId, ...learner });
  const call = await deliverConversationView({ owned, userId: learner.userId });

  if (!owned || !call || call.status !== "completed" || call.locked || call.runningMockId) {
    return null;
  }

  return { call, kind: "call", language: owned.row.language, targetRegion: owned.row.targetRegion };
}
