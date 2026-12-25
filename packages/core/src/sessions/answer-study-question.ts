import "server-only";
import { type Attempt, type StudySessionBlock, db, desc } from "@zoonk/db";
import { getSessionAttemptTarget } from "../checkpoints/_utils/checkpoint-answer-evidence";
import { isBlockDuelDecided } from "../checkpoints/_utils/checkpoint-outcome";
import { loadCheckpointReinforcement } from "../checkpoints/_utils/checkpoint-reinforcement";
import { loadClaimEvents } from "../learner/_utils/load-skill-claims";
import { listPassedOverToRelearn } from "../learner/_utils/skill-claims";
import { gradeTypedItemAnswer } from "../learner/_utils/typed-grading";
import { ITEM_IMAGE_INCLUDE } from "../library/items/item-image";
import { ITEM_SET_INCLUDE } from "../library/items/item-sets";
import { itemsReadableBy } from "../library/items/question-bank";
import { applyDrillRules } from "../mistakes/drill-answer";
import { lessonQuestionItem, withLessonReason } from "./_utils/lesson-question";
import { isLeftBlank } from "./_utils/net-score";
import { practiceSetView } from "./_utils/practice-sets";
import { recordStudyAnswer } from "./_utils/record-study-answer";
import { getBlockAnswers } from "./_utils/session-answers";
import { loadAnsweredSession } from "./_utils/session-events";
import {
  type GradedSessionAnswer,
  type SessionItem,
  gradeSessionAnswer,
  parseSessionItem,
  readRecordedAnswer,
} from "./_utils/session-items";
import { loadAnsweredTranscript } from "./_utils/set-transcript";
import { settleSavedSessionRecheck } from "./_utils/settle-saved-session-recheck";
import { type StudySessionRow, findOwnedStudyBlock } from "./_utils/study-session-access";
import { isWordBoardAnswer, wordBoardItem } from "./_utils/word-board";
import {
  type BlockPayload,
  getBlockItemIds,
  getBlockOrder,
  getLessonQuestion,
  getWordBoard,
  readBlockPayload,
} from "./block-payload";
import { getHyperdriveLevel, scoreAnswers } from "./brain-power";
import { type StudyAnswerInput, type StudyAnswerResult } from "./contract";

async function isPassedOverMiss({
  isCorrect,
  item,
  payload,
  session,
}: {
  isCorrect: boolean;
  item: SessionItem;
  payload: BlockPayload;
  session: StudySessionRow;
}): Promise<boolean> {
  if (isCorrect || getWordBoard(payload, item.id) || !session.goalId || !item.skillId) {
    return false;
  }

  const events = await loadClaimEvents({
    goalId: session.goalId,
    skillIds: [item.skillId],
    userId: session.userId,
  });

  return listPassedOverToRelearn(events).has(item.skillId);
}

/** Replays use the stored answer and avoid grading a changed typed submission with a model. */
function getStoredCheckpointAnswer({
  block,
  previous,
}: {
  block: StudySessionBlock;
  previous: Attempt | undefined;
}) {
  if (block.kind !== "checkpoint" || !previous) {
    return null;
  }

  return readRecordedAnswer(previous.answer);
}

/** A completed checkpoint still acknowledges a retry of an answer it already stored. */
function canAnswerBlock(block: StudySessionBlock): boolean {
  return block.status === "active" || (block.kind === "checkpoint" && block.status === "completed");
}

async function loadAnswerReinforcement({
  block,
  userId,
}: {
  block: StudySessionBlock;
  userId: string;
}): Promise<number | null> {
  if (block.kind !== "checkpoint") {
    return null;
  }

  const lessons = await loadCheckpointReinforcement({ block, userId });
  return lessons.length;
}

async function gradeStudyAnswer({
  answer,
  blockId,
  item,
  payload,
  session,
  userId,
}: {
  answer: StudyAnswerInput["answer"];
  blockId: string;
  item: SessionItem;
  payload: BlockPayload;
  session: StudySessionRow;
  userId: string;
}): Promise<GradedSessionAnswer> {
  const graded = withLessonReason(
    gradeSessionAnswer({ answer, blockId, item, ...getBlockOrder(payload) }),
    getLessonQuestion(payload, item.id),
  );

  if (item.format !== "typed" || graded.isCorrect || !("text" in answer)) {
    return graded;
  }

  const verdict = await gradeTypedItemAnswer({
    item,
    practicedLanguage: session.goal?.targetLanguage ?? null,
    subject: { goalId: session.goalId },
    text: answer.text,
    userId,
  });

  return {
    ...graded,
    explanation: verdict.feedback,
    isCorrect: verdict.isCorrect,
    snapshot: { ...graded.snapshot, explanation: verdict.feedback },
  };
}

async function loadStudyItem({
  block,
  input,
  payload,
  userId,
}: {
  block: StudySessionBlock;
  input: StudyAnswerInput;
  payload: BlockPayload;
  userId: string;
}) {
  const { itemId } = input;

  const board = getWordBoard(payload, itemId);

  if (board) {
    return isWordBoardAnswer(board, input.answer) ? wordBoardItem(board) : null;
  }

  const lessonQuestion = getLessonQuestion(payload, itemId);

  if (lessonQuestion) {
    return lessonQuestionItem(lessonQuestion);
  }

  const practiceIds = block.kind === "practice" ? payload.itemIds : [];

  const row = await db.query.items.findFirst({
    where: { ...itemsReadableBy(userId), id: itemId },
    with: { ...ITEM_IMAGE_INCLUDE.with, ...ITEM_SET_INCLUDE.with },
  });

  const item = row ? parseSessionItem(row) : null;

  if (!item?.set || item.set.kind === "audio" || !practiceIds.includes(itemId)) {
    return item;
  }

  const members = await db.query.items.findMany({
    columns: { id: true, setId: true },
    where: { id: { in: [...practiceIds] }, setId: item.set.id },
  });

  return { ...item, set: practiceSetView({ itemId, members, practiceIds, set: item.set }) };
}

/** Requires an owned session; diagnostic placement avoids notebook entries, while blank net-scored statements are not mistakes. */
export async function answerStudyQuestion({
  blockId,
  input,
  sessionId,
}: {
  blockId: string;
  input: StudyAnswerInput;
  sessionId: string;
}): Promise<StudyAnswerResult> {
  const owned = await findOwnedStudyBlock({ blockId, sessionId });

  if (owned.status !== "ready") {
    return owned;
  }

  const { block, session, userId } = owned;
  const payload = readBlockPayload(block);

  if (!canAnswerBlock(block)) {
    return { status: "blockNotActive" };
  }

  // Mock answers belong to the mock screen's saveMockAnswer flow.
  if (payload.checkpoint?.mock || !getBlockItemIds(payload).includes(input.itemId)) {
    return { status: "invalidItem" };
  }

  const [item, previous] = await Promise.all([
    loadStudyItem({ block, input, payload, userId }),
    db.query.attempts.findFirst({
      orderBy: (row) => [desc(row.answeredAt), desc(row.id)],
      where: {
        fromLesson: false,
        ...getSessionAttemptTarget(payload, input.itemId),
        studySessionId: sessionId,
        userId,
      },
    }),
  ]);

  if (!item) {
    return { status: "invalidItem" };
  }

  if (previous && block.kind !== "checkpoint") {
    return settleSavedSessionRecheck({ attempt: previous, session }).then(() => ({
      status: "alreadyAnswered" as const,
    }));
  }

  const storedAnswer = getStoredCheckpointAnswer({ block, previous });

  const graded = storedAnswer
    ? gradeSessionAnswer({
        answer: storedAnswer,
        blockId: block.id,
        item,
        ...getBlockOrder(payload),
      })
    : await gradeStudyAnswer({
        answer: input.answer,
        blockId: block.id,
        item,
        payload,
        session,
        userId,
      });

  const drill = payload.drills.find((candidate) => candidate.itemIds.includes(item.id));

  const drilled = applyDrillRules({
    dontKnow: "dontKnow" in input.answer,
    drill: drill ?? null,
    isCorrect: graded.isCorrect,
    misconception: graded.snapshot.misconception ?? null,
  });

  const result = await recordStudyAnswer({
    blank: isLeftBlank({ answer: input.answer, itemId: item.id, payload }),
    block,
    drilled,
    graded,
    input,
    item,
    passedOverMiss: await isPassedOverMiss({
      isCorrect: drilled.isCorrect,
      item,
      payload,
      session,
    }),
    session,
    sessionId,
    userId,
  });

  if (result.status !== "ready") {
    return result;
  }

  const { recorded } = result;

  const answers = await loadAnsweredSession({
    attemptId: recorded.attempt.id,
    created: result.created,
    session,
  });

  const isCheckpoint = block.kind === "checkpoint";
  const blockAnswers = getBlockAnswers({ answers, block, recordedAttemptId: recorded.attempt.id });

  const [transcript, reinforcementLessons] = await Promise.all([
    loadAnsweredTranscript({
      answeredItemIds: blockAnswers.flatMap(({ itemId }) => itemId ?? []),
      blockItemIds: getBlockItemIds(payload),
      duelOver: isBlockDuelDecided({ answers: blockAnswers, payload }),
      itemId: item.id,
      set: item.set,
    }),
    loadAnswerReinforcement({ block, userId }),
  ]);

  const { streak } = scoreAnswers({ answers });

  return {
    feedback: {
      blank: isLeftBlank({ answer: recorded.attempt.answer, itemId: item.id, payload }),
      correctAnswer: isCheckpoint ? null : graded.correctAnswer,
      ...(!isCheckpoint && { formattedAnswer: graded.formattedAnswer }),
      explanation: isCheckpoint || getWordBoard(payload, item.id) ? null : graded.explanation,
      hyperdrive: { level: getHyperdriveLevel(streak), streak },
      isCorrect: recorded.attempt.isCorrect,
      mistakeFixed: drill !== undefined && recorded.fixedMistakeIds.includes(drill.mistakeId),
      reinforcementLessons,
      savedToNotebook: recorded.mistake !== null,
      transcript,
      trap: isCheckpoint ? null : drilled.trap,
      workedSteps: isCheckpoint ? [] : graded.workedSteps,
    },
    status: "ready",
  };
}
