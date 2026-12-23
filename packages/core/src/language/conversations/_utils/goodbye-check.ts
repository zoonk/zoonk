import "server-only";
import { checkCallGoodbye } from "@zoonk/ai/tasks/language/call-goodbye";
import { type LanguageConversation } from "@zoonk/db";
import { toError, withoutPayload } from "@zoonk/utils/error";
import { logWarning } from "@zoonk/utils/logger";
import { type ConversationTurn } from "../../../live-calls/conversation-turn-contract";

/** A model failure keeps the call going. */
export async function saidGoodbye({
  row,
  turns,
  userId,
}: {
  row: Pick<LanguageConversation, "goalId">;
  turns: ConversationTurn[];
  userId: string;
}): Promise<boolean> {
  if (!turns.some((turn) => turn.speaker === "learner")) {
    return false;
  }

  try {
    const { data } = await checkCallGoodbye({
      analytics: {
        contentScope: "personal",
        distinctId: userId,
        ...(row.goalId ? { goalId: row.goalId } : {}),
      },
      turns,
    });

    return data.goodbye;
  } catch (error) {
    logWarning("Checking a live call failed", withoutPayload(toError(error)));
    return false;
  }
}
