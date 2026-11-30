import { type Goal, type StudySession, type TransactionClient } from "@zoonk/db";
import { isJsonObject } from "@zoonk/utils/json";
import { getDateInTimeZone } from "@zoonk/utils/time-zone";
import { type FollowUp } from "../../follow-ups/follow-up-contract";
import { oweFollowUps } from "../../follow-ups/owe-follow-ups";
import { findActiveGoalId } from "../../goals/_utils/goal-view";

/**
 * Memory reads a session once, at its first stop or end, as of that moment. A session without a
 * goal is read for the learner's active goal.
 */
export async function getSessionMemoryFollowUps({
  endedAt,
  goalId,
  sessionId,
  timeZone,
  userId,
}: {
  endedAt: Date;
  goalId: string | null;
  sessionId: string;
  timeZone: string;
  userId: string;
}): Promise<FollowUp[]> {
  const readGoalId = goalId ?? (await findActiveGoalId(userId));

  if (!readGoalId) {
    return [];
  }

  const date = getDateInTimeZone({ date: endedAt, timeZone }).toISOString().slice(0, 10);
  const end = { endedAt: endedAt.toISOString(), goalId: readGoalId, timeZone };

  return [
    { input: { ...end, sessionId }, kind: "rememberSession" },
    { input: { ...end, date }, kind: "checkDailyInsight" },
  ];
}

/** Call under the learner and session locks, in the transaction that records the end. */
export async function oweSessionPlanSettlement(
  tx: TransactionClient,
  {
    followUps,
    goal,
    owe = oweFollowUps,
    session,
    timeZone,
  }: {
    followUps: readonly FollowUp[];
    goal: Goal | null;
    owe?: typeof oweFollowUps;
    session: StudySession;
    timeZone: string;
  },
): Promise<boolean> {
  const { goalId } = session;
  const firstEnd = !session.endedAt && !session.stoppedAt;

  const testAnswer =
    !firstEnd && goal?.kind === "exam"
      ? await tx.attempt.findFirst({
          select: { id: true },
          where: { isPlacement: true, studySessionId: session.id, userId: session.userId },
        })
      : null;

  const planOwed = goalId !== null && (firstEnd || testAnswer !== null);

  const pending = planOwed
    ? await tx.followUp.findUnique({
        where: {
          userKindKey: { key: session.id, kind: "settleSessionPlan", userId: session.userId },
        },
      })
    : null;

  const rebalance =
    firstEnd ||
    (pending !== null && isJsonObject(pending.input) && pending.input.rebalance !== false);

  await owe({
    db: tx,
    followUps: [
      ...followUps,
      ...(planOwed
        ? [
            {
              input: {
                goalId,
                ...(!rebalance && { rebalance: false }),
                sessionId: session.id,
                timeZone,
              },
              kind: "settleSessionPlan" as const,
            },
          ]
        : []),
    ],
    userId: session.userId,
  });

  return planOwed;
}
