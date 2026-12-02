import "server-only";
import { type TransactionClient, prisma } from "@zoonk/db";
import { safeAsync } from "@zoonk/utils/error";
import {
  arePhaseChallengesRequired,
  withoutLockedPhaseChallenges,
} from "../../checkpoints/_utils/phase-challenge-access";
import { type oweFollowUps } from "../../follow-ups/owe-follow-ups";
import { markLearnerChanged } from "../../learner/_utils/mark-learner-changed";
import { type BrainPowerReward } from "../../milestones/milestone-reward";
import { isLearnerSkipped, readBlockPayload } from "../block-payload";
import { isDayBlock } from "../day-blocks";
import { type Mission } from "../missions";
import { type BlockMissionResult } from "../missions/block-mission-result";
import { getDayMissions } from "../missions/get-day-missions";
import { type MissionCompletionSource, settleMissions } from "../missions/settle-missions";
import { measureSessionState } from "./capture-snapshot";
import { getSessionMemoryFollowUps, oweSessionPlanSettlement } from "./owe-session-plan-settlement";
import { refitSessionLessons } from "./refit-session-lessons";
import { refreshPlanAroundSession } from "./refresh-plan";
import { type SessionAnswer, loadSessionAnswers } from "./session-answers";
import { trackSessionCompleted } from "./session-events";
import { recordSessionEnd, sumSessionSeconds } from "./session-ledger";
import { type SessionState, readFullMealReward } from "./session-snapshot";
import { STUDY_SESSION_INCLUDE, type StudySessionRow } from "./study-session-access";

type SessionDay = { session: StudySessionRow; timeZone: string; userId: string };

/** A no-transition result must roll back the learner mark taken before the session lock. */
class SessionCompletionUnchangedError extends Error {
  readonly status: "open" | "alreadyCompleted";

  constructor(status: "open" | "alreadyCompleted") {
    super(status);
    this.name = "SessionCompletionUnchangedError";
    this.status = status;
  }
}

/** Preserve session-end state so later lessons cannot change its summary. */
async function keepSessionEnd(
  tx: TransactionClient,
  { end, sessionId }: { end: SessionState; sessionId: string },
) {
  await tx.studySession.update({ data: { endSnapshot: end }, where: { id: sessionId } });
}

async function hasStudyForDayEnd(
  db: Pick<TransactionClient, "learningEvent">,
  session: StudySessionRow,
  visibleBlocks: StudySessionRow["blocks"],
): Promise<boolean> {
  const learnerSkipped = visibleBlocks.some((block) => isLearnerSkipped(block));

  const studied = learnerSkipped
    ? visibleBlocks.some((block) => block.status === "completed")
    : visibleBlocks.some((block) => isDayBlock(block));

  return (
    session.endedAt !== null ||
    studied ||
    (await sumSessionSeconds(db, { sessionId: session.id, userId: session.userId })) > 0
  );
}

function lastBlockFinish(blocks: StudySessionRow["blocks"]) {
  const finishes = blocks
    .filter((block) => isDayBlock(block))
    .flatMap((block) => block.completedAt?.getTime() ?? []);

  return finishes.length > 0 ? new Date(Math.max(...finishes)) : null;
}

function isUnfinishedDayBlock(block: StudySessionRow["blocks"][number]): boolean {
  return isDayBlock(block) && (block.status === "active" || block.status === "pending");
}

/** Completes only when no work remains; concurrent block finishes may close the session only once. */
async function completeIfFinished({
  answers,
  owe,
  session,
  timeZone,
  trackAnalytics,
  userId,
}: SessionDay &
  SessionCompletionEffects & { answers: readonly SessionAnswer[] }): Promise<boolean> {
  const required =
    !session.goal || (await arePhaseChallengesRequired({ goalKind: session.goal.kind, userId }));

  const eligible = (blocks: typeof session.blocks) =>
    withoutLockedPhaseChallenges({ blocks, phaseChallengesRequired: required });

  const visibleBlocks = eligible(session.blocks);

  if (
    visibleBlocks.some((block) => isUnfinishedDayBlock(block)) ||
    !(await hasStudyForDayEnd(prisma, session, visibleBlocks))
  ) {
    return false;
  }

  // A retry or an owed settlement can complete a session later; it still ended with its last block.
  const endedAt = lastBlockFinish(visibleBlocks) ?? new Date();

  const [end, memoryFollowUps] = await Promise.all([
    measureSessionState({ goalId: session.goalId, now: endedAt, timeZone, userId }),
    getSessionMemoryFollowUps({
      endedAt,
      goalId: session.goalId,
      sessionId: session.id,
      timeZone,
      userId,
    }),
  ]);

  const { data: completed, error } = await safeAsync(() =>
    prisma.$transaction(async (tx) => {
      await markLearnerChanged(tx, { planInputs: session.goalId !== null, userId });

      await tx.$queryRaw`
      SELECT id FROM study_sessions WHERE id = ${session.id}::uuid FOR NO KEY UPDATE
    `;

      // Reload after the queue lock to include work committed while completion waited.
      const locked = await tx.studySession.findUniqueOrThrow({
        include: STUDY_SESSION_INCLUDE,
        where: { id: session.id },
      });

      const lockedVisible = eligible(locked.blocks);

      if (
        lockedVisible.some((block) => isUnfinishedDayBlock(block)) ||
        !(await hasStudyForDayEnd(tx, locked, lockedVisible))
      ) {
        throw new SessionCompletionUnchangedError("open");
      }

      const refit = await refitSessionLessons(tx, { sessionId: session.id });

      if (refit.reserved) {
        return null;
      }

      const current = await tx.studySession.findUniqueOrThrow({
        include: STUDY_SESSION_INCLUDE,
        where: { id: session.id },
      });

      const visible = eligible(current.blocks);

      if (visible.some((block) => isUnfinishedDayBlock(block))) {
        return null;
      }

      const status = visible.some(
        (block) => block.status === "active" || block.status === "pending",
      )
        ? "active"
        : "completed";

      if (current.endedAt) {
        if (current.status === status) {
          throw new SessionCompletionUnchangedError(
            status === "completed" ? "alreadyCompleted" : "open",
          );
        }

        await tx.studySession.update({
          data: {
            ...(status === "completed" && { stopSummaryVisitId: null, summaryStopId: null }),
            status,
          },
          where: { id: session.id },
        });

        return { session: current, status };
      }

      const lastFinish = lastBlockFinish(visible) ?? endedAt;
      const visibleIds = new Set(visible.map((block) => block.id));

      await Promise.all(
        current.blocks
          .filter((block) => !visibleIds.has(block.id) && isDayBlock(block))
          .map((block) =>
            tx.studySessionBlock.update({
              data: { payload: { ...readBlockPayload(block), extra: true } },
              where: { id: block.id },
            }),
          ),
      );

      await tx.studySession.update({
        data: { endedAt: lastFinish, status, stopSummaryVisitId: null, summaryStopId: null },
        where: { id: session.id },
      });

      await keepSessionEnd(tx, { end, sessionId: session.id });

      await recordSessionEnd(tx, {
        endedAt: lastFinish,
        sessionId: session.id,
        timeZone,
        totals: {
          correctAnswers: answers.filter((answer) => answer.isCorrect).length,
          incorrectAnswers: answers.filter((answer) => !answer.isCorrect).length,
        },
        userId,
      });

      // Memory reads once at the first stop or end; later work belongs to the next session's reading.
      const firstEnd = !current.endedAt && !current.stoppedAt;

      await oweSessionPlanSettlement(tx, {
        followUps: [
          { input: { sessionId: session.id }, kind: "prepareSession" },
          ...(firstEnd ? memoryFollowUps : []),
        ],
        goal: session.goal,
        owe,
        session: current,
        timeZone,
      });

      return { session: current, status };
    }),
  );

  if (error instanceof SessionCompletionUnchangedError) {
    if (error.status === "alreadyCompleted" && session.goalId) {
      await refreshPlanAroundSession({ goalId: session.goalId, pace: "sampled" });
    }

    return error.status === "alreadyCompleted";
  }

  if (error) {
    throw error;
  }

  if (!completed) {
    return false;
  }

  // "10 more minutes" reopens a finished session; finishing it again isn't a new session.
  if (trackAnalytics && !completed.session.endedAt) {
    trackSessionCompleted({ ...session, ...completed.session });
  }

  if (session.goalId) {
    await refreshPlanAroundSession({ goalId: session.goalId, pace: "sampled" });
  }

  return completed.status === "completed";
}

/** Seeds run outside a request: they record owed work without starting it and send no analytics. */
export type SessionCompletionEffects = { owe?: typeof oweFollowUps; trackAnalytics?: boolean };

type SettledSessionDay = {
  fullMealPaid: boolean;
  fullMealReward: BrainPowerReward | null;
  missionResult: BlockMissionResult;
  missions: Mission[];
  session: StudySessionRow;
  sessionCompleted: boolean;
};

/** Settles missions and completes the session when nothing remains; the full-meal reward pays once per goal's day. */
export async function settleSessionDay({
  blockId,
  owe,
  rewardMissions = true,
  sessionId,
  source,
  timeZone,
  trackAnalytics = true,
  userId,
}: SessionCompletionEffects & {
  blockId?: string;
  /** Ending an unasked challenge closes the session without paying a completion reward. */
  rewardMissions?: boolean;
  sessionId: string;
  /** The activity that finished the block, when its screen says what it did to the missions. */
  source?: MissionCompletionSource;
  timeZone: string;
  userId: string;
}): Promise<SettledSessionDay> {
  const session = await prisma.studySession.findUniqueOrThrow({
    include: STUDY_SESSION_INCLUDE,
    where: { id: sessionId },
  });

  const [answers, settled] = await Promise.all([
    loadSessionAnswers({ blocks: session.blocks, sessionId, userId }),
    // Server Action tag expiry would replace the block's earned-mission moment before its screen closes.
    rewardMissions
      ? settleMissions({
          blockId,
          revalidation: "skip",
          sessionId,
          source,
          timeZone,
          trackAnalytics,
          userId,
        })
      : getDayMissions({ session, timeZone }).then((missions) => ({
          blockResult: null,
          fullMealPaid: false,
          fullMealReward: null,
          missions,
        })),
  ]);

  const { missions, fullMealPaid } = settled;
  const paidReward = settled.fullMealPaid ? settled.fullMealReward : null;
  const day = { session, timeZone, userId };
  const sessionCompleted = await completeIfFinished({ ...day, answers, owe, trackAnalytics });

  return {
    fullMealPaid,
    fullMealReward: paidReward ?? readFullMealReward(session.startSnapshot),
    missionResult: settled.blockResult ?? { completed: [], fullMealPaid: false },
    missions,
    session,
    sessionCompleted,
  };
}
