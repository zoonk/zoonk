import "server-only";
import { and, prisma } from "@zoonk/db";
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
  const testedOut = { completedAt: testedOutAt, status: "testedOut" as const };

  const plans = await prisma.orm.public.Plan.where((row) =>
    and(
      row.goal.some((entry) =>
        and(entry.id.neq(goalId), entry.status.neq("archived"), entry.userId.eq(userId)),
      ),
      row.items.some(testedOut),
    ),
  )
    .include("goal")
    .include("items", (items) => items.where(testedOut).select("id"))
    .all();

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
