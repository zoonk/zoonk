import { found, prisma } from "@zoonk/db";
import { createGoalPath } from "../create-goal-plan";
import { claimNoticeLanding, endNoticeWait, getNoticeWaitEnd } from "../notice-wait";
import { type PlanGraph } from "../path/plan-state";

export async function noticeWaitFixture({
  goalId,
  now = new Date(),
}: {
  goalId: string;
  now?: Date;
}): Promise<void> {
  await found(
    prisma.orm.public.Plan.where({ goalId }).updateAll({ noticeWaitUntil: getNoticeWaitEnd(now) }),
  );
}

export async function followNoticeReading({ goalId, graph }: { goalId: string; graph: PlanGraph }) {
  await noticeWaitFixture({ goalId });
  await claimNoticeLanding({ goalId });

  const followed = await createGoalPath({ followNotice: true, goalId, graph });
  await endNoticeWait(goalId);

  return followed;
}
