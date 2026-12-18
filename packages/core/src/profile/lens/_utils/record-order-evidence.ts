import "server-only";
import { type TransactionClient } from "@zoonk/db";
import { type LessonOrder } from "@zoonk/db/enums";
import {
  decideOrderAfterLesson,
  readOrderEvidence,
  resolveLessonOrder,
} from "../lesson-order-rules";

/**
 * Counts one first finish of a lesson the order could move, in the completion's transaction, and
 * changes an order the learner didn't pick once they keep switching it the same way. The change
 * applies from the next lesson, which shows a line saying so.
 */
export async function recordLessonOrderEvidence(
  tx: TransactionClient,
  {
    goalId,
    now,
    override,
    runId,
    userId,
  }: { goalId: string; now: Date; override: LessonOrder | null; runId: string; userId: string },
): Promise<boolean> {
  const [row, profile] = await Promise.all([
    tx.goalLens.findFirst({ where: { goalId, userId } }),
    tx.userLearningProfile.findUnique({ select: { memoryEnabled: true }, where: { userId } }),
  ]);

  const memoryEnabled = profile?.memoryEnabled ?? true;
  const current = resolveLessonOrder({ memoryEnabled, row, sayingText: null });
  const noticeSeen = row?.orderNoticeOwedAt ? { orderNoticeOwedAt: null } : {};

  const decision = decideOrderAfterLesson({
    current,
    evidence: readOrderEvidence(row),
    memoryEnabled,
    override,
    runId,
  });

  const data = decision?.flipTo
    ? {
        order: decision.flipTo,
        orderEvidence: [],
        orderNoticeOwedAt: now,
        orderSayingId: null,
        orderSetAt: now,
        orderSetBy: "app" as const,
      }
    : { ...noticeSeen, ...(decision && { orderEvidence: decision.evidence }) };

  if (Object.keys(data).length === 0) {
    return false;
  }

  await tx.goalLens.upsert({
    create: { ...data, goalId, userId },
    update: data,
    where: { goalId },
  });

  return true;
}

/**
 * For a completion: counts only a lesson's first finish that reported an order, toward the goal
 * its study block belongs to, else the learner's active goal.
 */
export async function recordFinishedLessonOrder(
  tx: TransactionClient,
  {
    isFirstCompletion,
    now,
    override,
    runId,
    sessionGoalId,
    userId,
  }: {
    isFirstCompletion: boolean;
    now: Date;
    override: LessonOrder | null | undefined;
    runId: string;
    sessionGoalId: string | null | undefined;
    userId: string;
  },
): Promise<boolean> {
  if (override === undefined || !isFirstCompletion) {
    return false;
  }

  const profile = sessionGoalId
    ? null
    : await tx.userLearningProfile.findUnique({
        select: { activeGoalId: true },
        where: { userId },
      });

  const goalId = sessionGoalId ?? profile?.activeGoalId;

  return goalId ? recordLessonOrderEvidence(tx, { goalId, now, override, runId, userId }) : false;
}
