import "server-only";
import { prisma } from "@zoonk/db";
import { safeAsync } from "@zoonk/utils/error";
import { logWarning } from "@zoonk/utils/logger";
import { getLearnerSession } from "../../users/get-session";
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
  const session = await getLearnerSession();

  if (!session) {
    return { status: "unauthorized" };
  }

  const organizationId = session.site?.organizationId;

  if (
    organizationId &&
    !(await prisma.orm.public.LanguageConversation.where({
      id: conversationId,
      userId: session.user.id,
    })
      .where((call) => call.goal.some({ organizationId }))
      .select("id")
      .first())
  ) {
    return { status: "notFound" };
  }

  const connection = await prisma.orm.public.LiveCallConnection.where({
    conversationId,
    id: connectionId,
    userId: session.user.id,
  }).first();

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
