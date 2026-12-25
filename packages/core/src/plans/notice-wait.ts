import "server-only";
import { type TransactionClient, db, eq, foundRow, matching, tables } from "@zoonk/db";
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
  const plan = await tx.query.plans.findFirst({
    columns: { noticeWaitUntil: true },
    where: { id: planId },
  });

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
  const goal = await db.query.goals.findFirst({ columns: { userId: true }, where: { id: goalId } });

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
  const goal = await db.query.goals.findFirst({
    where: { id: goalId },
    with: { plan: { columns: { id: true } } },
  });

  if (!goal?.plan) {
    return false;
  }

  const planId = goal.plan.id;

  return writeLearnerChange({ lockPlanIds: [planId], userId: goal.userId }, async (tx) => {
    const plan = await tx.query.plans.findFirst({ where: { id: planId } });

    if (!plan?.noticeWaitUntil || plan.noticeWaitUntil <= now) {
      return unchanged(false);
    }

    const until = new Date(now.getTime() + LANDING_MS);

    if (plan.noticeWaitUntil.getTime() === until.getTime()) {
      return unchanged(true);
    }

    foundRow(
      await tx
        .update(tables.plans)
        .set({ noticeWaitUntil: until })
        .where(eq(tables.plans.id, plan.id))
        .returning({ id: tables.plans.id }),
    );

    return true;
  });
}

export async function endNoticeWait(goalId: string): Promise<void> {
  const goal = await db.query.goals.findFirst({
    where: { id: goalId },
    with: { plan: { columns: { id: true } } },
  });

  if (!goal?.plan) {
    return;
  }

  const planId = goal.plan.id;

  const count = await writeLearnerChange(
    { lockPlanIds: [planId], userId: goal.userId },
    async (tx) => {
      const { rowCount } = await tx
        .update(tables.plans)
        .set({ noticeWaitEndedAt: new Date(), noticeWaitUntil: null })
        .where(matching.plans({ id: planId, noticeWaitUntil: { isNotNull: true } }));

      return rowCount || unchanged(0);
    },
  );

  if (count > 0) {
    await revalidateGoalPlan(goalId);
  }
}
