import "server-only";
import { type StudySessionBlock, prisma } from "@zoonk/db";
import { type CheckpointOutcome } from "../checkpoints/_utils/checkpoint-outcome";
import { getAnswerTimeZone } from "../learner/_utils/owned-goal";
import { readFinishedChapter } from "../mind-maps/finished-chapters";
import { getPracticeTimeZone } from "../mistakes/mistake-availability";
import { findReminderOffer } from "../reminders/_utils/reminder-offer";
import { completeBlockMoment } from "./_utils/block-completion";
import { finishEmptyBlock } from "./_utils/finish-empty-block";
import { finishMapReview } from "./_utils/finish-map-review";
import { finishMistakeBlock } from "./_utils/finish-mistake-block";
import { findLessonFinish, markLessonBlockDone, readFinishedLessonId } from "./_utils/lesson-block";
import { getNetScore, getNetScoredItemIds } from "./_utils/net-score";
import { prepareQuestionBlock } from "./_utils/prepare-question-block";
import { trackBlockCompleted } from "./_utils/session-events";
import { gradeSessionAnswer, parseSessionItem, readRecordedAnswer } from "./_utils/session-items";
import { type ProgressChange } from "./_utils/session-progress";
import {
  type QuestionBlockSettlement,
  countOpenedCapsules,
  settleQuestionBlock,
} from "./_utils/settle-question-block";
import { type StudySessionRow, findOwnedStudyBlock } from "./_utils/study-session-access";
import { findTestOutOffer } from "./_utils/test-out-offer";
import { isMapReview, readBlockPayload } from "./block-payload";
import { type CheckpointResultView, type StudyBlockCompletion } from "./completion-contract";
import { type StudySessionTimeZoneInput } from "./contract";
import { type MissionCompletionSource } from "./missions/settle-missions";

export type FinishStudyBlockResult =
  | { completion: StudyBlockCompletion; status: "ready" }
  | { status: "blockFinished" }
  | { status: "lessonNotFinished" }
  | { status: "noAnswers" }
  | { status: "notFound" }
  | { status: "unauthorized" }
  | { status: "unanswered" };

type OwnedBlock = {
  block: StudySessionBlock;
  session: StudySessionRow;
  timeZone: string;
  userId: string;
};

/** Replayed settlements have no Energy delta because only their first finish celebrates it. */
type SettledQuestionBlock =
  | {
      settlement: Omit<QuestionBlockSettlement, "energy" | "seconds"> & {
        energy: ProgressChange | null;
      };
      status: "ready";
    }
  | { status: "blockFinished" };

/** Mock results own their mission moment; other blocks return it through their own completion. */
async function findMissionSource(
  block: StudySessionBlock,
): Promise<MissionCompletionSource | undefined> {
  if (!readBlockPayload(block).checkpoint?.mock) {
    return undefined;
  }

  const mock = await prisma.mockExam.findUnique({
    select: { id: true },
    where: { blockId: block.id },
  });

  return mock ? { id: mock.id, kind: "mockExam" } : undefined;
}

async function toCheckpointResult({
  blockId,
  checkpoint,
  itemIds,
  keepsStoredOrder,
  sessionId,
  userId,
}: {
  blockId: string;
  checkpoint: CheckpointOutcome | null;
  keepsStoredOrder?: boolean;
  itemIds: string[];
  sessionId: string;
  userId: string;
}): Promise<CheckpointResultView | null> {
  if (!checkpoint) {
    return null;
  }

  const [items, attempts] = await Promise.all([
    prisma.item.findMany({ where: { id: { in: itemIds } } }),
    prisma.attempt.findMany({
      select: { answer: true, isCorrect: true, itemId: true },
      where: { fromLesson: false, itemId: { in: itemIds }, studySessionId: sessionId, userId },
    }),
  ]);

  const answers = attempts.flatMap((attempt) => {
    const row = items.find((item) => item.id === attempt.itemId);
    const item = row ? parseSessionItem(row) : null;
    const answer = readRecordedAnswer(attempt.answer);

    if (!item || !answer) {
      return [];
    }

    const graded = gradeSessionAnswer({ answer, blockId, item, keepsStoredOrder });

    return [
      {
        correctAnswer: graded.correctAnswer,
        explanation: graded.explanation,
        isCorrect: attempt.isCorrect,
        itemId: item.id,
        workedSteps: graded.workedSteps,
      },
    ];
  });

  return { ...checkpoint, answers };
}

/** Read-only replay of stored rewards; must not write or pay them again. */
async function readSettledQuestionBlock(owned: OwnedBlock): Promise<SettledQuestionBlock> {
  const prepared = await prepareQuestionBlock(owned);
  const reward = readBlockPayload(owned.block).milestoneReward;

  if (typeof prepared === "string" || !reward) {
    return { status: "blockFinished" };
  }

  return {
    settlement: {
      answers: prepared.own,
      brainPower: owned.block.brainPower,
      brainPowerBefore: reward.brainPower.before,
      capsulesOpened: countOpenedCapsules(prepared),
      checkpoint: prepared.checkpoint,
      correct: prepared.correct,
      energy: null,
      topHyperdrive: prepared.scored.topLevel,
      total: prepared.own.length,
    },
    status: "ready",
  };
}

/** Retries replay the stored moment and resume unfinished day/milestone settlement without paying twice. */
async function finishQuestionBlock(
  owned: OwnedBlock & { source?: MissionCompletionSource },
): Promise<FinishStudyBlockResult> {
  const settled =
    owned.block.status === "completed"
      ? await readSettledQuestionBlock(owned)
      : await settleQuestionBlock(owned);

  if (settled.status === "emptyBlock") {
    return finishEmptyBlock(owned);
  }

  if (settled.status !== "ready") {
    return settled;
  }

  const { settlement } = settled;
  const payload = readBlockPayload(owned.block);

  const answeredItemIds = settlement.answers.flatMap((answer) =>
    answer.itemId ? [answer.itemId] : [],
  );

  // Matching questions in a net-scored review still grade independently of its statements.
  const netItemIds = new Set(getNetScoredItemIds([owned.block]));
  const answeredNetItemIds = answeredItemIds.filter((itemId) => netItemIds.has(itemId));

  const [checkpoint, netScore] = await Promise.all([
    toCheckpointResult({
      blockId: owned.block.id,
      checkpoint: settlement.checkpoint,
      itemIds: answeredItemIds,
      keepsStoredOrder: !payload.shufflesOptions,
      sessionId: owned.session.id,
      userId: owned.userId,
    }),
    netItemIds.size > 0
      ? getNetScore({
          itemIds: answeredNetItemIds,
          sessionId: owned.session.id,
          userId: owned.userId,
        })
      : null,
  ]);

  const completion = await completeBlockMoment({
    blockId: owned.block.id,
    brainPowerBefore: settlement.brainPowerBefore,
    energy: settlement.energy,
    payload,
    result: {
      brainPower: settlement.brainPower,
      capsulesOpened: settlement.capsulesOpened,
      checkpoint,
      correct: settlement.correct,
      finishedChapter: null,
      netScore,
      reminderOffer: null,
      testOutOffer: null,
      topHyperdrive: settlement.topHyperdrive,
      total: settlement.total,
    },
    sessionId: owned.session.id,
    source: owned.source,
    timeZone: owned.timeZone,
    userId: owned.userId,
  });

  return { completion, status: "ready" };
}

/** Requires the lesson already completed; records its existing reward and time without paying again, including on retries. */
export async function finishLessonBlock({
  energy = null,
  ...owned
}: OwnedBlock & {
  /** Energy before and after the lesson, when its completion just added it. */
  energy?: ProgressChange | null;
}): Promise<FinishStudyBlockResult> {
  const finish = await findLessonFinish(owned);

  if (!finish) {
    return { status: "lessonNotFinished" };
  }

  const lessonId = owned.block.lessonId ?? readFinishedLessonId(finish.contentIds);
  const progress = await prisma.userProgress.findUnique({ where: { userId: owned.userId } });

  const { goalId } = owned.session;

  const done = await markLessonBlockDone({
    block: owned.block,
    brainPower: finish.brainPower,
    eventId: finish.id,
    firstCompletion: finish.kind === "lesson",
    goalId,
    lessonId,
    timeZone: owned.timeZone,
    userId: owned.userId,
  });

  if (done) {
    trackBlockCompleted({ block: owned.block, seconds: finish.seconds, session: owned.session });
  }

  const [testOutOffer, finishedChapter, reminderOffer] = await Promise.all([
    lessonId && goalId ? findTestOutOffer({ goalId, lessonId, userId: owned.userId }) : null,
    // Read again: marking the block done may have finished the chapter after `finish` was read.
    prisma.learningEvent
      .findUniqueOrThrow({ select: { contentIds: true }, where: { id: finish.id } })
      .then((event) => readFinishedChapter(event.contentIds)),
    findReminderOffer({
      goalStudyTime: owned.session.goal?.studyTime ?? null,
      userId: owned.userId,
    }),
  ]);

  const completion = await completeBlockMoment({
    blockId: owned.block.id,
    brainPowerBefore: Number(progress?.totalBrainPower ?? 0) - finish.brainPower,
    energy,
    payload: readBlockPayload(owned.block),
    result: {
      brainPower: finish.brainPower,
      capsulesOpened: 0,
      checkpoint: null,
      correct: finish.correctAnswers,
      finishedChapter,
      netScore: null,
      reminderOffer,
      testOutOffer,
      topHyperdrive: 0,
      total: finish.correctAnswers + finish.incorrectAnswers,
    },
    sessionId: owned.session.id,
    timeZone: owned.timeZone,
    userId: owned.userId,
  });

  return { completion, status: "ready" };
}

/** Requires an owned session; learn blocks can finish only after lesson-player completion. */
export async function finishStudyBlock({
  blockId,
  input,
  sessionId,
  showsMapReview,
}: {
  blockId: string;
  input: StudySessionTimeZoneInput;
  sessionId: string;
  showsMapReview?: boolean;
}): Promise<FinishStudyBlockResult> {
  const owned = await findOwnedStudyBlock({ blockId, sessionId });

  if (owned.status !== "ready") {
    return owned;
  }

  const payload = readBlockPayload(owned.block);

  if (payload.mistakeIds.length > 0) {
    const timeZone = await getPracticeTimeZone({
      goal: owned.session.goal,
      timeZone: input.timeZone,
      userId: owned.userId,
    });

    return finishMistakeBlock({ ...owned, payload, timeZone });
  }

  const timeZone = getAnswerTimeZone({ goal: owned.session.goal, timeZone: input.timeZone });
  const context = { ...owned, timeZone };

  if (isMapReview(payload)) {
    return finishMapReview({ ...context, showsMapReview });
  }

  if (owned.block.kind === "learn") {
    return finishLessonBlock(context);
  }

  const { mistakeIds, patternId } = readBlockPayload(owned.block);

  if (mistakeIds.length > 0 || patternId) {
    return { status: "notFound" };
  }

  const source = await findMissionSource(owned.block);

  if (owned.block.status === "skipped") {
    if (readBlockPayload(owned.block).checkpointAbandoned) {
      return finishEmptyBlock(context);
    }

    return { status: "blockFinished" };
  }

  return finishQuestionBlock({ ...context, source });
}
