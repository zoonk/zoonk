import "server-only";
import { prisma } from "@zoonk/db";
import { type LessonOrder, type PreferenceSetBy } from "@zoonk/db/enums";
import { cacheTag } from "next/cache";
import { getGoalsCacheTag, getLearningProfileCacheTag } from "../../cache/tags";
import { readActiveGoal, readLearningProfile } from "../../learner/facts/learning-profile";
import { getSession } from "../../users/get-session";
import { DEFAULT_LESSON_ORDER } from "./lens-contract";
import { resolveLessonOrder } from "./lesson-order-rules";

export type PlayerLessonOrder = {
  /** Null for a guest or a learner without a goal, who play the default order. */
  goalId: string | null;
  /** True while the app changed the order and the learner hasn't finished a lesson that said so. */
  noticeOwed: boolean;
  setBy: PreferenceSetBy | null;
  value: LessonOrder;
};

const DEFAULT_PLAYER_ORDER: PlayerLessonOrder = {
  goalId: null,
  noticeOwed: false,
  setBy: null,
  value: DEFAULT_LESSON_ORDER,
};

/** The order the learner's active goal plays its lessons in. */
export async function getLessonOrder(): Promise<PlayerLessonOrder> {
  "use cache: private";

  const session = await getSession();

  if (!session || session.user.isAnonymous) {
    return DEFAULT_PLAYER_ORDER;
  }

  const userId = session.user.id;
  cacheTag(getLearningProfileCacheTag(userId), getGoalsCacheTag(userId));

  const [goal, profile] = await Promise.all([readActiveGoal(userId), readLearningProfile(userId)]);

  if (!goal) {
    return DEFAULT_PLAYER_ORDER;
  }

  const row = await prisma.goalLens.findUnique({
    select: {
      order: true,
      orderEvidence: true,
      orderNoticeOwedAt: true,
      orderSayingId: true,
      orderSetBy: true,
    },
    where: { goalId: goal.id },
  });

  const order = resolveLessonOrder({
    memoryEnabled: profile?.memoryEnabled ?? true,
    row,
    sayingText: null,
  });

  return {
    goalId: goal.id,
    noticeOwed: order.setBy === "app" && row?.orderNoticeOwedAt !== null,
    setBy: order.setBy,
    value: order.value,
  };
}
