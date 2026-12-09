import "server-only";
import { type StudySessionBlock, prisma } from "@zoonk/db";
import { type CheckpointOutcome } from "../checkpoints/_utils/checkpoint-outcome";
import {
  getGoalContentLanguage,
  inLearnerScript,
} from "../language/reading-script/_utils/learner-script";
import { getAnswerTimeZone } from "../learner/_utils/owned-goal";
import { readFinishedChapter } from "../mind-maps/finished-chapters";
import { getPracticeTimeZone } from "../mistakes/mistake-availability";
import { findReminderOffer } from "../reminders/_utils/reminder-offer";
import { getSession } from "../users/get-session";
import { completeBlockMoment } from "./_utils/block-completion";
import { readFocusedBlockSeconds } from "./_utils/block-timing";
import { finishEmptyBlock } from "./_utils/finish-empty-block";
import { finishMapReview } from "./_utils/finish-map-review";
import { finishMistakeBlock } from "./_utils/finish-mistake-block";
import { findLessonFinish, markLessonBlockDone, readFinishedLessonId } from "./_utils/lesson-block";
import { getNetScore, getNetScoredItemIds } from "./_utils/net-score";
import { readSettledQuestionBlock } from "./_utils/read-settled-question-block";
import { type SessionAnswer } from "./_utils/session-answers";
import { trackBlockCompleted } from "./_utils/session-events";
import { gradeSessionAnswer, parseSessionItem, readRecordedAnswer } from "./_utils/session-items";
import { type ProgressChange } from "./_utils/session-progress";
import { settleQuestionBlock } from "./_utils/settle-question-block";
import { type StudySessionRow, findStudyBlockFor } from "./_utils/study-session-access";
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
  blockAnswers,
  blockId,
  checkpoint,
  itemIds,
  keepsStoredOrder,
}: {
  blockAnswers: readonly SessionAnswer[];
  blockId: string;
  checkpoint: CheckpointOutcome | null;
  keepsStoredOrder?: boolean;
  itemIds: string[];
}): Promise<CheckpointResultView | null> {
  if (!checkpoint) {
    return null;
  }

  const [items, attempts] = await Promise.all([
    prisma.item.findMany({ where: { id: { in: itemIds } } }),
    prisma.attempt.findMany({
      select: { answer: true, id: true },
      where: { id: { in: blockAnswers.map(({ id }) => id) } },
    }),
  ]);

  const recorded = new Map(attempts.map(({ answer, id }) => [id, answer]));

  const answers = blockAnswers.flatMap((attempt) => {
    const row = items.find((item) => item.id === attempt.itemId);
    const item = row ? parseSessionItem(row) : null;
    const answer = readRecordedAnswer(recorded.get(attempt.id));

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

/** Retries replay the stored moment and resume unfinished day/milestone settlement without paying twice. */
async function finishQuestionBlock(
  owned: OwnedBlock & { source?: MissionCompletionSource },
): Promise<FinishStudyBlockResult> {
  const first =
    owned.block.status === "completed"
      ? await readSettledQuestionBlock(owned)
      : await settleQuestionBlock(owned);

  const settled =
    first.status === "blockFinished" && owned.block.status !== "completed"
      ? await prisma.studySessionBlock
          .findUniqueOrThrow({ where: { id: owned.block.id } })
          .then((block) =>
            block.status === "completed" ? readSettledQuestionBlock({ ...owned, block }) : first,
          )
      : first;

  if (settled.status === "emptyBlock") {
    return finishEmptyBlock(owned);
  }

  if (settled.status !== "ready") {
    return settled;
  }

  const { settlement } = settled;
  const { payload } = settlement;

  const answeredItemIds = settlement.answers.flatMap((answer) =>
    answer.itemId ? [answer.itemId] : [],
  );

  // Matching questions in a net-scored review still grade independently of its statements.
  const netItemIds = new Set(getNetScoredItemIds([owned.block]));
  const answeredNetItemIds = answeredItemIds.filter((itemId) => netItemIds.has(itemId));

  const [checkpoint, netScore] = await Promise.all([
    toCheckpointResult({
      blockAnswers: settlement.answers,
      blockId: owned.block.id,
      checkpoint: settlement.checkpoint,
      itemIds: answeredItemIds,
      keepsStoredOrder: !payload.shufflesOptions,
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
    seconds: readFocusedBlockSeconds(owned.block),
    sessionId: owned.session.id,
    source: owned.source,
    timeZone: owned.timeZone,
    userId: owned.userId,
  });

  return readCompletion(
    settlement.badge
      ? { ...completion, milestones: [...completion.milestones, settlement.badge] }
      : completion,
    owned,
  );
}

function readCompletion(completion: StudyBlockCompletion, { session, userId }: OwnedBlock) {
  return inLearnerScript(
    { completion, status: "ready" as const },
    { fresh: true, language: getGoalContentLanguage(session.goal), userId },
  );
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
    seconds: finish.seconds,
    sessionId: owned.session.id,
    timeZone: owned.timeZone,
    userId: owned.userId,
  });

  return readCompletion(completion, owned);
}

type FinishStudyBlockInput = {
  blockId: string;
  input: StudySessionTimeZoneInput;
  sessionId: string;
  showsMapReview?: boolean;
};

/**
 * Internal: `userId` must come from a session, or a held take's own row when the daily sweep settles
 * a notebook run the learner left.
 */
export async function finishStudyBlockFor({
  blockId,
  input,
  sessionId,
  showsMapReview,
  userId,
}: FinishStudyBlockInput & { userId: string }): Promise<FinishStudyBlockResult> {
  const owned = await findStudyBlockFor({ blockId, sessionId, userId });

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

/** Requires an owned session; learn blocks can finish only after lesson-player completion. */
export async function finishStudyBlock(
  input: FinishStudyBlockInput,
): Promise<FinishStudyBlockResult> {
  const session = await getSession();

  return session
    ? finishStudyBlockFor({ ...input, userId: session.user.id })
    : { status: "unauthorized" };
}
