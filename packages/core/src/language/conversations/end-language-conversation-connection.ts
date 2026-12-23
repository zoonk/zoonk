import "server-only";
import { prisma } from "@zoonk/db";
import { leaveLiveCall } from "../../live-calls/leave-live-call";
import { getLearnerSession } from "../../users/get-session";

export type EndLanguageConversationConnectionResult =
  | { status: "ended" }
  | { status: "notFound" | "unauthorized" };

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

  return leaveLiveCall({ connectionId, ownerId: conversationId, userId: session.user.id });
}
