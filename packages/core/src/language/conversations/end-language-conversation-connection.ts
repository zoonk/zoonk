import "server-only";
import { prisma } from "@zoonk/db";
import { safeAsync } from "@zoonk/utils/error";
import { logWarning } from "@zoonk/utils/logger";
import { getSession } from "../../users/get-session";
import { endLiveCall } from "./end-live-call";

export type EndLanguageConversationConnectionResult =
  | { status: "ended" }
  | { status: "unauthorized" | "notFound" };

/**
 * The app has already left the call, so the learner never waits on Google here: a call that isn't
 * settled yet is settled by the next one or its deadline.
 */
export async function endLanguageConversationConnection({
  connectionId,
  conversationId,
}: {
  connectionId: string;
  conversationId: string;
}): Promise<EndLanguageConversationConnectionResult> {
  const session = await getSession();

  if (!session) {
    return { status: "unauthorized" };
  }

  const connection = await prisma.liveCallConnection.findFirst({
    where: { conversationId, id: connectionId, userId: session.user.id },
  });

  if (!connection) {
    return { status: "notFound" };
  }

  const ended = await safeAsync(() => endLiveCall({ connectionId, reason: "learner" }));

  if (ended.error) {
    logWarning("[live-calls] Google didn't say whether a call the learner left is over:", {
      connectionId,
      error: ended.error,
    });
  }

  return { status: "ended" };
}
