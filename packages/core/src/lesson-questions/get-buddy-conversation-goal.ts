import "server-only";
import { db } from "@zoonk/db";
import { isUuid } from "@zoonk/utils/uuid";
import { cacheTag } from "next/cache";
import { getBuddyConversationsCacheTag } from "../cache/tags";
import { getLearnerSession } from "../users/get-session";

/** Resolves a goal-less Buddy deep link to an owned conversation's goal. */
export async function getBuddyConversationGoalId(conversationId: string): Promise<string | null> {
  "use cache: private";

  const session = await getLearnerSession();

  if (!session || !isUuid(conversationId)) {
    return null;
  }

  const userId = session.user.id;

  const thread = await db.query.lessonQuestionThreads.findFirst({
    columns: { goalId: true },
    where: {
      goal: { ...(session.site && { organizationId: session.site.organizationId }), userId },
      id: conversationId,
      kind: "plan",
      questions: true,
      userId,
    },
  });

  if (thread?.goalId) {
    cacheTag(getBuddyConversationsCacheTag(userId, thread.goalId));
  }

  return thread?.goalId ?? null;
}
