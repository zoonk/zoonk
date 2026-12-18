import "server-only";
import { type LessonOrder } from "@zoonk/db/enums";
import { isUuid } from "@zoonk/utils/uuid";
import { revalidateCacheTags } from "../../cache/revalidate-cache-tags";
import { getLearningProfileCacheTag } from "../../cache/tags";
import { writeLearnerChange } from "../../learner/_utils/write-learner-change";
import { getSession } from "../../users/get-session";

export type SetLessonOrderResult =
  | { order: LessonOrder; status: "saved" }
  | { status: "notFound" | "unauthorized" };

/** The learner's own pick for one goal's lessons, which the app never changes after. */
export async function setLessonOrder({
  goalId,
  order,
}: {
  goalId: string;
  order: LessonOrder;
}): Promise<SetLessonOrderResult> {
  const session = await getSession();

  if (!session || session.user.isAnonymous) {
    return { status: "unauthorized" };
  }

  const userId = session.user.id;

  if (!isUuid(goalId)) {
    return { status: "notFound" };
  }

  const saved = await writeLearnerChange({ userId }, async (tx) => {
    const goal = await tx.goal.findFirst({
      select: { id: true },
      where: { id: goalId, status: { not: "archived" }, userId },
    });

    if (!goal) {
      return false;
    }

    const data = {
      order,
      orderEvidence: [],
      orderNoticeOwedAt: null,
      orderSayingId: null,
      orderSetAt: new Date(),
      orderSetBy: "learner" as const,
    };

    await tx.goalLens.upsert({
      create: { ...data, goalId, userId },
      update: data,
      where: { goalId },
    });

    return true;
  });

  if (!saved) {
    return { status: "notFound" };
  }

  revalidateCacheTags([getLearningProfileCacheTag(userId)]);
  return { order, status: "saved" };
}
