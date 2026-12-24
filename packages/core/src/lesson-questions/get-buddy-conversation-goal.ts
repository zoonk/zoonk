import "server-only";
import { and, prisma } from "@zoonk/db";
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

  const organizationId = session.site?.organizationId;

  const thread = await prisma.orm.public.LessonQuestionThread.where({
    id: conversationId,
    kind: "plan",
    userId,
  })
    .where((row) =>
      and(
        row.goal.some((goal) =>
          and(
            goal.userId.eq(userId),
            ...(organizationId ? [goal.organizationId.eq(organizationId)] : []),
          ),
        ),
        row.questions.some(),
      ),
    )
    .select("goalId")
    .first();

  if (thread?.goalId) {
    cacheTag(getBuddyConversationsCacheTag(userId, thread.goalId));
  }

  return thread?.goalId ?? null;
}
