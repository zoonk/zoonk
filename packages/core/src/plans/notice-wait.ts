import "server-only";
import { type TransactionClient, and, found, prisma } from "@zoonk/db";
import { unchanged, writeLearnerChange } from "../learner/_utils/write-learner-change";
import { revalidatePlanTags } from "./_utils/replan";
import { type PlanView } from "./plan-view-contract";

const NOTICE_WAIT_MS = 360_000;

const LANDING_MS = 300_000;

class NoticeLandingExpiredError extends Error {
  constructor() {
    super("The plan stopped waiting for the notice's reading before it landed.");
    this.name = "NoticeLandingExpiredError";
  }
}

export function isNoticeLandingExpiredError(error: unknown): boolean {
  return error instanceof NoticeLandingExpiredError;
}

/**
 * Throws unless the plan still waits for the notice's reading; call it in the transaction that
 * writes the plan.
 */
export async function checkNoticeLanding(tx: TransactionClient, planId: string): Promise<void> {
  const plan = await tx.orm.public.Plan.where({ id: planId }).select("noticeWaitUntil").first();

  if (!plan?.noticeWaitUntil || plan.noticeWaitUntil <= new Date()) {
    throw new NoticeLandingExpiredError();
  }
}

export function getNoticeWaitState({
  noticeWaitUntil,
  now,
}: {
  noticeWaitUntil: Date | null;
  now: Date;
}): PlanView["notice"] {
  if (!noticeWaitUntil) {
    return null;
  }

  return noticeWaitUntil > now ? "reading" : "usual";
}

export function getNoticeWaitEnd(now: Date): Date {
  return new Date(now.getTime() + NOTICE_WAIT_MS);
}

async function revalidateGoalPlan(goalId: string) {
  const goal = await prisma.orm.public.Goal.where({ id: goalId }).select("userId").first();

  if (goal) {
    revalidatePlanTags(goal.userId);
  }
}

export async function claimNoticeLanding({
  goalId,
  now = new Date(),
}: {
  goalId: string;
  now?: Date;
}): Promise<boolean> {
  const goal = await prisma.orm.public.Goal.where({ id: goalId })
    .include("plan", (plan) => plan.select("id"))
    .first();

  if (!goal?.plan) {
    return false;
  }

  const planId = goal.plan.id;

  return writeLearnerChange({ lockPlanIds: [planId], userId: goal.userId }, async (tx) => {
    const plan = await tx.orm.public.Plan.where({ id: planId }).first();

    if (!plan?.noticeWaitUntil || plan.noticeWaitUntil <= now) {
      return unchanged(false);
    }

    const until = new Date(now.getTime() + LANDING_MS);

    if (plan.noticeWaitUntil.getTime() === until.getTime()) {
      return unchanged(true);
    }

    await found(tx.orm.public.Plan.where({ id: plan.id }).updateAll({ noticeWaitUntil: until }));
    return true;
  });
}

export async function endNoticeWait(goalId: string): Promise<void> {
  const goal = await prisma.orm.public.Goal.where({ id: goalId })
    .include("plan", (plan) => plan.select("id"))
    .first();

  if (!goal?.plan) {
    return;
  }

  const planId = goal.plan.id;

  const count = await writeLearnerChange(
    { lockPlanIds: [planId], userId: goal.userId },
    async (tx) => {
      const updated = await tx.orm.public.Plan.where((row) =>
        and(row.id.eq(planId), row.noticeWaitUntil.isNotNull()),
      ).updateAndCount({ noticeWaitEndedAt: new Date(), noticeWaitUntil: null });

      return updated > 0 ? updated : unchanged(0);
    },
  );

  if (count > 0) {
    await revalidateGoalPlan(goalId);
  }
}
