import "server-only";
import { prisma } from "@zoonk/db";
import { cacheTag } from "next/cache";
import { getGoalsCacheTag, getLearningProfileCacheTag } from "../../cache/tags";
import { readActiveGoal, readLearningProfile } from "../../learner/facts/learning-profile";
import { getSession } from "../../users/get-session";
import { resolveLessonOrder } from "../lens/lesson-order-rules";
import { toSayingView } from "./_utils/saying-view";
import { type HowYouLearnView } from "./saying-contract";

/** The learner's sayings, oldest first, and how their active goal orders its lessons. */
export async function getHowYouLearn(): Promise<HowYouLearnView | null> {
  "use cache: private";

  const session = await getSession();

  if (!session) {
    return null;
  }

  const userId = session.user.id;
  cacheTag(getLearningProfileCacheTag(userId), getGoalsCacheTag(userId));

  const [sayings, goal, profile] = await Promise.all([
    prisma.learnerSaying.findMany({
      orderBy: [{ createdAt: "asc" }, { id: "asc" }],
      where: { removedAt: null, userId },
    }),
    readActiveGoal(userId),
    readLearningProfile(userId),
  ]);

  const memoryEnabled = profile?.memoryEnabled ?? true;

  const row = goal
    ? await prisma.goalLens.findUnique({
        select: { order: true, orderEvidence: true, orderSayingId: true, orderSetBy: true },
        where: { goalId: goal.id },
      })
    : null;

  const views = sayings.map((saying) => toSayingView(saying));
  const fromSaying = views.find((saying) => saying.id === row?.orderSayingId);

  const order = goal
    ? resolveLessonOrder({ memoryEnabled, row, sayingText: fromSaying?.text ?? null })
    : null;

  return {
    order:
      goal && order
        ? {
            ...order,
            followsStudy: memoryEnabled && order.setBy !== "learner",
            goalId: goal.id,
            goalTitle: goal.displayName,
          }
        : null,
    sayings: views,
  };
}
