import "server-only";
import { type Filter, db } from "@zoonk/db";
import { getAnswerTimeZone } from "../learner/_utils/owned-goal";
import { announceTestedOutItems } from "./announce-tested-out-items";
import { unlessPlanConflict } from "./plan-conflict";

/** Read the saved transition so a retry can announce it after the item write already committed. */
export async function announceSharedTestOuts({
  goalId,
  now,
  testedOutAt,
  userId,
}: {
  goalId: string;
  now: Date;
  testedOutAt: Date;
  userId: string;
}): Promise<void> {
  const testedOut = {
    completedAt: { eq: testedOutAt },
    status: "testedOut",
  } satisfies Filter<"planItems">;

  const plans = await db.query.plans.findMany({
    where: { goal: { id: { ne: goalId }, status: { ne: "archived" }, userId }, items: testedOut },
    with: { goal: true, items: { columns: { id: true }, where: testedOut } },
  });

  if (plans.length === 0) {
    return;
  }

  await Promise.all(
    plans.map((plan) =>
      unlessPlanConflict(() =>
        announceTestedOutItems({
          goalId: plan.goalId,
          now,
          planItemIds: plan.items.map((item) => item.id),
          timeZone: getAnswerTimeZone({ goal: plan.goal }),
        }),
      ),
    ),
  );
}
