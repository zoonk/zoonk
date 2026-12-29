import "server-only";
import { type Filter } from "@zoonk/db";
import { outsideRunningMock } from "../../../exams/mocks/_utils/running-mock";

/** The calls a goal's history lists: a running mock's speaking part stays out until it's handed in. */
export async function finishedCalls({ goalId, userId }: { goalId: string; userId: string }) {
  return {
    endedAt: { isNotNull: true },
    goalId,
    startedAt: { isNotNull: true },
    status: "completed",
    userId,
    ...(await outsideRunningMock(userId)),
  } satisfies Filter<"languageConversations">;
}
