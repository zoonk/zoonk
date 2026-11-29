import "server-only";
import { type StudySessionBlock, type TransactionClient, prisma } from "@zoonk/db";
import { safeAsync } from "@zoonk/utils/error";
import { fillCheckpointQuestions } from "../checkpoints/_utils/fill-checkpoint-questions";
import { arePhaseChallengesRequired } from "../checkpoints/_utils/phase-challenge-access";
import { type WritingNeedsChoice } from "../exams/essays/writing-contract";
import { startScheduledSitting } from "../exams/mocks/_utils/start-scheduled-mock";
import { markLearnerChanged } from "../learner/_utils/mark-learner-changed";
import { getAnswerTimeZone } from "../learner/_utils/owned-goal";
import { getCompletionEnergyContext } from "../stats/completion-energy";
import { lockStudyBlockClocks, pausedBlockTiming } from "./_utils/block-timing";
import { captureSessionSnapshot } from "./_utils/capture-snapshot";
import { oweStartedDaySettlements } from "./_utils/owe-started-day-settlements";
import { trackSessionStarted } from "./_utils/session-events";
import { startBlockClock } from "./_utils/start-block-clock";
import {
  STUDY_SESSION_INCLUDE,
  type StudySessionRow,
  findOwnedStudyBlock,
} from "./_utils/study-session-access";
import { withoutReviewedSkills } from "./_utils/without-reviewed-skills";
import { readBlockPayload } from "./block-payload";
import { getStoredBlockWait } from "./block-wait";
import { type StudyBlockStartInput } from "./contract";

type StartedStudyBlock = Pick<
  StudySessionBlock,
  "id" | "kind" | "lessonId" | "startedAt" | "status"
>;

/** On questionsNeeded, requestChallengeQuestions must finish before retrying Start. */
export type StartStudyBlockResult =
  | { block: StartedStudyBlock; status: "ready" }
  | { status: "blockFinished" }
  | { reason: "challenge" | "lessons"; status: "earlierFirst" }
  | { status: "notFound" }
  | { status: "plusRequired" }
  | { status: "preparing" }
  | { status: "questionsNeeded" }
  | { status: "signUpRequired" }
  | { status: "unauthorized" }
  | WritingNeedsChoice;

/** Replays and refusals must roll back the marks taken before the domain locks. */
class StudyBlockStartUnchangedError extends Error {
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

async function loadStartableBlock({
  blockId,
  now,
  session,
  timeZone,
  tx,
}: {
  blockId: string;
  now: Date;
  session: StudySessionRow;
  timeZone: string;
  tx: TransactionClient;
}) {
  const saved = await tx.studySessionBlock.findUnique({ where: { id: blockId } });

  if (!saved || saved.sessionId !== session.id) {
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

  const wait = getStoredBlockWait({ block, blocks: locked.blocks });

  if (wait) {
    throw new StudyBlockStartUnchangedError({ reason: wait, status: "earlierFirst" });
  }

  const goal = locked.goalId ? await tx.goal.findUnique({ where: { id: locked.goalId } }) : null;

  return { ...locked, goal };
}

/** Requires ownership; fills checkpoint questions before starting, and owes the session's preparation. */
export async function startStudyBlock({
  blockId,
  input,
  sessionId,
  showsMapReview,
}: {
  blockId: string;
  input: StudyBlockStartInput;
  sessionId: string;
  showsMapReview?: boolean;
}): Promise<StartStudyBlockResult> {
  const owned = await findOwnedStudyBlock({ blockId, sessionId });

  if (owned.status !== "ready") {
    return owned;
  }

  const { block, session, userId } = owned;

  if (block.status === "completed" || block.status === "skipped") {
    return { status: "blockFinished" };
  }

  const checkpoint = readBlockPayload(block).checkpoint;

  if (
    block.kind === "checkpoint" &&
    checkpoint &&
    !checkpoint.mock &&
    checkpoint.kind !== "weekly" &&
    session.goal &&
    !(await arePhaseChallengesRequired({ goalKind: session.goal.kind, userId }))
  ) {
    return { status: "plusRequired" };
  }

  const snapshotAt = new Date();
  const timeZone = getAnswerTimeZone({ goal: session.goal, timeZone: input.timeZone });

  /** Snapshot reads use the global client; finish them before owning any transition locks. */
  const snapshot = session.startedAt
    ? null
    : await captureSessionSnapshot({ goalId: session.goalId, now: snapshotAt, timeZone, userId });

  const attempt = await safeAsync(() =>
    prisma.$transaction(async (tx) => {
      await markLearnerChanged(tx, { userId });

      const { completedAt: now } = await getCompletionEnergyContext({
        timeZone,
        transaction: tx,
        userId,
      });

      const lockedIds = await lockStudyBlockClocks({ blockId, tx, userId });

      const { block: current, changed } = await loadStartableBlock({
        blockId,
        now,
        session,
        timeZone,
        tx,
      });

      if (current.status === "skipped") {
        return { status: "blockFinished" as const };
      }

      const locked = await lockStartableSession({ block: current, sessionId, tx, userId });

      const sitting = await startScheduledSitting({
        block: current,
        goal: locked.goal,
        now,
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

        throw new StudyBlockStartUnchangedError({
          block: { id, kind, lessonId, startedAt, status },
          status: "ready",
        });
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

      return startBlockClock({
        block: current,
        lockedIds,
        now,
        session: locked,
        showsMapReview,
        snapshot,
        timeZone,
        tx,
      });
    }),
  );

  if (attempt.error instanceof StudyBlockStartUnchangedError) {
    return attempt.error.result;
  }

  if (attempt.error) {
    throw attempt.error;
  }

  const result = attempt.data;

  if (result.status !== "ready") {
    return result;
  }

  if (result.opened) {
    trackSessionStarted(result.session);
  }

  return { block: result.block, status: "ready" };
}
