import "server-only";
import { type StudySessionBlock, type TransactionClient } from "@zoonk/db";
import { fillCheckpointQuestions } from "../../checkpoints/_utils/fill-checkpoint-questions";
import { getEntitlementViewerFor } from "../../entitlements/_utils/entitlement-viewer";
import { claimUsageInWrite } from "../../entitlements/claim-usage";
import { startScheduledSitting } from "../../exams/mocks/_utils/start-scheduled-mock";
import { oweFollowUps } from "../../follow-ups/owe-follow-ups";
import { markLearnerChanged } from "../../learner/_utils/mark-learner-changed";
import {
  isOwnExplanation,
  ownExplanationItems,
  startableLessonWhere,
} from "../../lesson-player/_utils/lesson-rows";
import { getCompletionEnergyContext } from "../../stats/completion-energy";
import { readBlockPayload } from "../block-payload";
import { getStoredBlockWait } from "../block-wait";
import { type StudyBlockStartInput } from "../contract";
import { type StartStudyBlockResult } from "../start-study-block";
import { lockStudyBlockClocks, pausedBlockTiming } from "./block-timing";
import { waitsInDay } from "./blocks-wait-in-day";
import { oweStartedDaySettlements } from "./owe-started-day-settlements";
import { type SessionSnapshot } from "./session-snapshot";
import { startBlockClock } from "./start-block-clock";
import { STUDY_SESSION_INCLUDE, type StudySessionRow } from "./study-session-access";
import { withoutReviewedSkills } from "./without-reviewed-skills";

/** Replays and refusals must roll back the marks taken before the domain locks. */
export class StudyBlockStartUnchangedError extends Error {
  readonly result: StartStudyBlockResult;

  constructor(result: StartStudyBlockResult) {
    super(result.status);
    this.name = "StudyBlockStartUnchangedError";
    this.result = result;
  }
}

function isRunningBlock(block: StudySessionBlock): boolean {
  const timing = readBlockPayload(block).timing;
  return block.status === "active" && Boolean(timing ? timing.activeAt : block.startedAt);
}

async function admitLessonBlock(block: StudySessionBlock, tx: TransactionClient, userId: string) {
  if (block.kind !== "learn" || !block.lessonId) {
    return false;
  }

  const lesson = await tx.lesson.findFirst({
    select: { id: true, planItems: ownExplanationItems(userId) },
    where: { ...startableLessonWhere(userId), id: block.lessonId },
  });

  if (!lesson || isOwnExplanation(lesson)) {
    return false;
  }

  const viewer = await getEntitlementViewerFor(userId, tx);

  const { decision, recorded } = viewer
    ? await claimUsageInWrite({ kind: "lessonStart", targetId: lesson.id, transaction: tx, viewer })
    : { decision: { status: "unauthorized" as const }, recorded: false };

  if (decision.status !== "allowed") {
    throw new StudyBlockStartUnchangedError({ refusal: decision, status: "lessonRefused" });
  }

  return recorded;
}

async function loadStartableBlock({
  blockId,
  expectedLessonId,
  now,
  session,
  timeZone,
  tx,
}: {
  blockId: string;
  expectedLessonId?: string;
  now: Date;
  session: StudySessionRow;
  timeZone: string;
  tx: TransactionClient;
}) {
  const saved = await tx.studySessionBlock.findUnique({ where: { id: blockId } });

  if (!saved || saved.sessionId !== session.id) {
    throw new StudyBlockStartUnchangedError({ status: "notFound" });
  }

  if (expectedLessonId !== undefined && saved.lessonId !== expectedLessonId) {
    throw new StudyBlockStartUnchangedError({ status: "notFound" });
  }

  if (saved.status === "completed" || saved.status === "skipped") {
    throw new StudyBlockStartUnchangedError({ status: "blockFinished" });
  }

  const current = await withoutReviewedSkills({ block: saved, now, session, timeZone, tx });

  if (current !== saved) {
    await tx.studySessionBlock.update({
      data: {
        payload: {
          ...readBlockPayload(current),
          ...(current.status === "skipped" && { timing: pausedBlockTiming({ block: saved, now }) }),
        },
        status: current.status,
      },
      where: { id: blockId },
    });
  }

  if (current.status === "skipped") {
    await oweStartedDaySettlements(tx, [current]);
  }

  return { block: current, changed: current !== saved };
}

async function lockStartableSession({
  block,
  sessionId,
  tx,
  userId,
}: {
  block: StudySessionBlock;
  sessionId: string;
  tx: TransactionClient;
  userId: string;
}) {
  await tx.$queryRaw`
      SELECT id FROM study_sessions WHERE id = ${sessionId}::uuid FOR NO KEY UPDATE
    `;

  // Relations load one at a time: a transaction's connection runs one query at once.
  const locked = await tx.studySession.findFirst({
    include: { blocks: STUDY_SESSION_INCLUDE.blocks },
    where: { id: sessionId, userId },
  });

  if (!locked) {
    throw new StudyBlockStartUnchangedError({ status: "notFound" });
  }

  const wait = (await waitsInDay(tx, locked.goalId))
    ? getStoredBlockWait({ block, blocks: locked.blocks })
    : null;

  if (wait) {
    throw new StudyBlockStartUnchangedError({ reason: wait, status: "earlierFirst" });
  }

  const goal = locked.goalId ? await tx.goal.findUnique({ where: { id: locked.goalId } }) : null;

  return { ...locked, goal };
}

/**
 * Starts a block of a session `userId` owns, in the caller's transaction; a refusal throws
 * `StudyBlockStartUnchangedError` so the caller rolls back. `owe` writes the work the start owes:
 * a script with no request to start it after records it instead.
 */
export async function startBlockInTransaction({
  blockId,
  expectedLessonId,
  input,
  owe = oweFollowUps,
  reviewMaps,
  session,
  snapshot,
  timeZone,
  tx,
  userId,
}: {
  blockId: string;
  expectedLessonId?: string;
  input: StudyBlockStartInput;
  owe?: typeof oweFollowUps;
  reviewMaps?: Parameters<typeof startBlockClock>[0]["reviewMaps"];
  session: StudySessionRow;
  snapshot: SessionSnapshot | null;
  timeZone: string;
  tx: TransactionClient;
  userId: string;
}) {
  await markLearnerChanged(tx, { userId });

  const { completedAt: now } = await getCompletionEnergyContext({
    timeZone,
    transaction: tx,
    userId,
  });

  const lockedIds = await lockStudyBlockClocks({ blockId, tx, userId });

  const { block: current, changed } = await loadStartableBlock({
    blockId,
    expectedLessonId,
    now,
    session,
    timeZone,
    tx,
  });

  if (current.status === "skipped") {
    return { status: "blockFinished" as const };
  }

  const locked = await lockStartableSession({ block: current, sessionId: session.id, tx, userId });
  const lessonClaimed = await admitLessonBlock(current, tx, userId);

  const sitting = await startScheduledSitting({
    block: current,
    goal: locked.goal,
    now,
    owe,
    sessionDate: locked.localDate,
    timeZone,
    tx,
    userId,
  });

  if (sitting === "plusRequired" || sitting === "signUpRequired") {
    throw new StudyBlockStartUnchangedError({ status: sitting });
  }

  if (typeof sitting === "object" && sitting !== null) {
    throw new StudyBlockStartUnchangedError(sitting);
  }

  if (sitting === "preparing") {
    return { status: "preparing" as const };
  }

  if (sitting === "finished") {
    return { status: "blockFinished" as const };
  }

  if (
    sitting !== "created" &&
    !changed &&
    locked.status === "active" &&
    locked.startedAt &&
    isRunningBlock(current)
  ) {
    const { id, kind, lessonId, startedAt, status } = current;
    const block = { id, kind, lessonId, startedAt, status };

    if (locked.summaryStopId) {
      await tx.studySession.update({
        data: { stopSummaryVisitId: null, summaryStopId: null },
        where: { id: locked.id },
      });
    }

    if (locked.summaryStopId || lessonClaimed) {
      return { block, lessonClaimed, opened: false, session: locked, status: "ready" as const };
    }

    throw new StudyBlockStartUnchangedError({ block, status: "ready" });
  }

  const filled = await fillCheckpointQuestions({
    afterWriting: input.afterWriting,
    block: current,
    goal: locked.goal,
    now,
    tx,
    userId,
  });

  if (!filled) {
    throw new StudyBlockStartUnchangedError({ status: "questionsNeeded" });
  }

  const started = await startBlockClock({
    block: current,
    lockedIds,
    now,
    owe,
    reviewMaps,
    session: locked,
    snapshot,
    timeZone,
    tx,
  });

  return { ...started, lessonClaimed };
}
