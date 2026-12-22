import "server-only";
import { type StudySessionBlock, type TransactionClient } from "@zoonk/db";
import { fillCheckpointQuestions } from "../../checkpoints/_utils/fill-checkpoint-questions";
import { getEntitlementViewerFor } from "../../entitlements/_utils/entitlement-viewer";
import { claimUsageInWrite } from "../../entitlements/claim-usage";
import { type AnytimeMockSetup } from "../../exams/mocks/_utils/anytime-mock-setup";
import { startStopSitting } from "../../exams/mocks/_utils/start-stop-sitting";
import { type OweFollowUps } from "../../follow-ups/owe-follow-ups";
import { markLearnerChanged } from "../../learner/_utils/mark-learner-changed";
import {
  isOwnExplanation,
  ownExplanationItems,
  startableLessonWhere,
} from "../../lesson-player/_utils/lesson-rows";
import { getCompletionEnergyContext } from "../../stats/completion-energy";
import { readBlockPayload } from "../block-payload";
import { type StudyBlockStartInput } from "../contract";
import { oweBlockCompletion } from "../settle-owed-session-day";
import { type StartStudyBlockResult } from "../start-study-block";
import { lockStudyBlockClocks, pausedBlockTiming } from "./block-timing";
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

async function admitLessonBlock({
  block,
  goalId,
  tx,
  userId,
}: {
  block: StudySessionBlock;
  goalId: string | null;
  tx: TransactionClient;
  userId: string;
}) {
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
    ? await claimUsageInWrite({
        kind: "lessonStart",
        subject: { goalId },
        targetId: lesson.id,
        transaction: tx,
        viewer,
      })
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

  if (saved.status !== "active") {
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

  return { block: current, changed: current !== saved };
}

async function lockStartableSession({
  sessionId,
  tx,
  userId,
}: {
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

  const goal = locked.goalId ? await tx.goal.findUnique({ where: { id: locked.goalId } }) : null;

  return { ...locked, goal };
}

export async function startBlockInTransaction({
  blockId,
  expectedLessonId,
  input,
  mockSetup,
  owe,
  reviewMaps,
  session,
  timeZone,
  tx,
  userId,
}: {
  blockId: string;
  expectedLessonId?: string;
  input: StudyBlockStartInput;
  mockSetup?: AnytimeMockSetup;
  /** What writes the work a mock's start owes; the seed records it without a request to run it after. */
  owe?: OweFollowUps;
  reviewMaps?: Parameters<typeof startBlockClock>[0]["reviewMaps"];
  session: StudySessionRow;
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

  // Everything it asked was reviewed elsewhere: it ends here, and its stop moves on.
  if (current.status === "skipped") {
    await oweBlockCompletion(tx, { block: current, rewardMissions: false, timeZone, userId });
    return { status: "blockFinished" as const };
  }

  const locked = await lockStartableSession({ sessionId: session.id, tx, userId });

  const lessonClaimed = await admitLessonBlock({
    block: current,
    goalId: session.goalId,
    tx,
    userId,
  });

  const mock = await startStopSitting({
    block: current,
    goal: locked.goal,
    now,
    owe,
    setup: mockSetup,
    timeZone,
    tx,
    userId,
  });

  if (mock?.status === "preparing") {
    return mock;
  }

  if (mock && mock.status !== "started" && mock.status !== "running") {
    throw new StudyBlockStartUnchangedError(mock);
  }

  if (!changed && mock?.status !== "started" && isRunningBlock(current)) {
    const { id, kind, lessonId, startedAt, status } = current;
    const block = { id, kind, lessonId, startedAt, status };

    if (lessonClaimed) {
      return { block, lessonClaimed, status: "ready" as const };
    }

    throw new StudyBlockStartUnchangedError({ block, status: "ready" });
  }

  const filled = await fillCheckpointQuestions({
    afterWriting: input.afterWriting,
    block: current,
    goal: locked.goal,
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
    reviewMaps,
    session: locked,
    timeZone,
    tx,
  });

  return { ...started, lessonClaimed };
}
