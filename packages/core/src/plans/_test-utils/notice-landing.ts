import { prisma } from "@zoonk/db";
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
  await prisma.plan.update({ data: { noticeWaitUntil: getNoticeWaitEnd(now) }, where: { goalId } });
}

export async function followNoticeReading({ goalId, graph }: { goalId: string; graph: PlanGraph }) {
  await noticeWaitFixture({ goalId });
  await claimNoticeLanding({ goalId });

  const followed = await createGoalPath({ followNotice: true, goalId, graph });
  await endNoticeWait(goalId);

  return followed;
}
