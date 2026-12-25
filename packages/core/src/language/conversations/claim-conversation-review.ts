import { desc, eq, tables } from "@zoonk/db";
import { lockUsageForViewer } from "../../entitlements/_utils/usage-lock";
import { unchanged, writeLearnerChange } from "../../learner/_utils/write-learner-change";

export type ReviewClaim =
  | { status: "owner"; test: boolean }
  | { runId: string; status: "joined" }
  | { status: "settled" }
  | { status: "conversationEnded" | "notFound" };

export async function claimConversationReview({
  connectionId,
  conversationId,
  replaces,
  runId,
  userId,
}: {
  connectionId: string;
  conversationId: string;
  replaces?: string;
  runId: string;
  userId: string;
}): Promise<ReviewClaim> {
  return writeLearnerChange<ReviewClaim>({ userId }, async (transaction) => {
    await lockUsageForViewer({ transaction, userId });

    const [conversation, latest] = await Promise.all([
      transaction.query.languageConversations.findFirst({ where: { id: conversationId, userId } }),
      transaction.query.liveCallConnections.findFirst({
        orderBy: (row) => [desc(row.createdAt), desc(row.id)],
        where: { conversationId, userId },
      }),
    ]);

    if (!conversation) {
      return unchanged({ status: "notFound" as const });
    }

    if (conversation.status === "completed") {
      return unchanged({ status: "settled" as const });
    }

    const test = conversation.kind === "speakingMock" || conversation.kind === "examSpeaking";

    if (conversation.reviewRunId === runId) {
      return unchanged({ status: "owner" as const, test });
    }

    if (latest?.id !== connectionId) {
      return unchanged({ status: "conversationEnded" as const });
    }

    if (conversation.reviewRunId !== null && conversation.reviewRunId !== replaces) {
      return unchanged({ runId: conversation.reviewRunId, status: "joined" as const });
    }

    await transaction
      .update(tables.languageConversations)
      .set({ reviewRunId: runId })
      .where(eq(tables.languageConversations.id, conversationId));

    return { status: "owner" as const, test };
  });
}
