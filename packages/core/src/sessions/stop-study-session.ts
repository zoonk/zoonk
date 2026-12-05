import "server-only";
import { randomUUID } from "node:crypto";
import { prisma } from "@zoonk/db";
import { findActiveSubscriptionForUser } from "../auth/subscription";
import { loadVisiblePhaseBlocks } from "../checkpoints/_utils/phase-challenge-access";
import { getAnswerTimeZone } from "../learner/_utils/owned-goal";
import { unchanged, writeLearnerChange } from "../learner/_utils/write-learner-change";
import {
  getSessionMemoryFollowUps,
  oweSessionPlanSettlement,
} from "./_utils/owe-session-plan-settlement";
import { refreshPlanAroundSession } from "./_utils/refresh-plan";
import { isUnstudiedSkippedDay } from "./_utils/session-ledger";
import { settleQuestionBlock } from "./_utils/settle-question-block";
import { settleSessionDay } from "./_utils/settle-session-day";
import {
  type OwnedStudySession,
  type StudySessionRow,
  findOwnedStudySession,
} from "./_utils/study-session-access";
import { type StudySessionTimeZoneInput } from "./contract";
import { finishLessonBlock } from "./finish-study-block";
import {
  type StudySessionSummaryResult,
  getStudySessionSummary,
} from "./get-study-session-summary";

type StopContext = { session: StudySessionRow; timeZone: string; userId: string };

/** Keep unfinished lessons and partial duels open; score only work already completed. */
async function settleActiveBlocks({ session, timeZone, userId }: StopContext) {
  const active = session.blocks.filter((block) => block.status === "active");

  await Promise.all(
    active.map((block) =>
      block.kind === "learn"
        ? finishLessonBlock({ block, session, timeZone, userId })
        : settleQuestionBlock({ block, session, timeZone, userId }),
    ),
  );
}

/** Returns true only to the request that records the first stop. */
async function markSessionStop({ session, timeZone, userId }: StopContext) {
  const stoppedAt = new Date();

  const followUps = await getSessionMemoryFollowUps({
    endedAt: stoppedAt,
    goalId: session.goalId,
    sessionId: session.id,
    timeZone,
    userId,
  });

  return writeLearnerChange({ userId }, async (tx) => {
    await tx.$queryRaw`
      SELECT id FROM study_sessions WHERE id = ${session.id}::uuid FOR NO KEY UPDATE
    `;

    const current = await tx.studySession.findUniqueOrThrow({
      include: { blocks: true, goal: { select: { kind: true } } },
      where: { id: session.id },
    });

    const visibleBlocks = await loadVisiblePhaseBlocks({
      ...current,
      readSubscription: (ownerId) =>
        findActiveSubscriptionForUser({ client: tx, now: new Date(), userId: ownerId }),
    });

    if (await isUnstudiedSkippedDay(tx, { ...current, visibleBlocks })) {
      return unchanged(false);
    }

    const stopped = current.status !== "completed" && !current.summaryStopId;
    const firstStop = stopped && !current.stoppedAt;

    if (stopped) {
      await tx.studySession.update({
        data: { ...(firstStop && { stoppedAt }), summaryStopId: randomUUID() },
        where: { id: session.id },
      });
    }

    const planOwed = await oweSessionPlanSettlement(tx, {
      followUps: firstStop
        ? [{ input: { sessionId: session.id }, kind: "prepareSession" }, ...followUps]
        : [],
      goal: session.goal,
      session: current,
      timeZone,
    });

    return stopped || planOwed ? firstStop : unchanged(false);
  });
}

/**
 * Requires ownership; preserves unfinished work for resumption and owes memory, preparation and a
 * rebalance only on the first stop. For a caller that reads the summary on its next page.
 */
export async function recordStudySessionStop({
  input,
  sessionId,
}: {
  input: StudySessionTimeZoneInput;
  sessionId: string;
}): Promise<Exclude<OwnedStudySession, { status: "ready" }> | { status: "ready" }> {
  const owned = await findOwnedStudySession(sessionId);

  if (owned.status !== "ready") {
    return owned;
  }

  const { session, userId } = owned;

  const visibleBlocks = await loadVisiblePhaseBlocks(session);

  if (await isUnstudiedSkippedDay(prisma, { ...session, visibleBlocks })) {
    return { status: "notFound" };
  }

  const timeZone = getAnswerTimeZone({ goal: session.goal, timeZone: input.timeZone });

  await settleActiveBlocks({ session, timeZone, userId });
  const settled = await settleSessionDay({ sessionId: session.id, timeZone, userId });

  // Completion already owes memory; repeated stops must not run another model.
  if (!settled.sessionCompleted && (await markSessionStop({ session, timeZone, userId }))) {
    await refreshPlanAroundSession({ goalId: session.goalId, pace: "sampled" });
  }

  return { status: "ready" };
}

export async function stopStudySession(input: {
  input: StudySessionTimeZoneInput;
  sessionId: string;
  showsMapReview?: boolean;
}): Promise<StudySessionSummaryResult> {
  const stopped = await recordStudySessionStop(input);
  return stopped.status === "ready" ? getStudySessionSummary(input) : stopped;
}
