import "server-only";
import { prisma } from "@zoonk/db";
import { safeAsync } from "@zoonk/utils/error";
import { logWarning } from "@zoonk/utils/logger";
import { endLiveCall } from "../../live-calls/end-live-call";
import { getLearnerSession } from "../../users/get-session";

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
  const session = await getLearnerSession();

  if (!session) {
    return { status: "unauthorized" };
  }

  if (
    session.site &&
    !(await prisma.languageConversation.findFirst({
      select: { id: true },
      where: {
        goal: { organizationId: session.site.organizationId },
        id: conversationId,
        userId: session.user.id,
      },
    }))
  ) {
    return { status: "notFound" };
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
