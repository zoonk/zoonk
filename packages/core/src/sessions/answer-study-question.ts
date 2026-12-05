import "server-only";
import { type Attempt, type StudySessionBlock, prisma } from "@zoonk/db";
import { getSessionAttemptTarget } from "../checkpoints/_utils/checkpoint-answer-evidence";
import { isBlockDuelDecided } from "../checkpoints/_utils/checkpoint-outcome";
import { loadCheckpointReinforcement } from "../checkpoints/_utils/checkpoint-reinforcement";
import { loadClaimEvents, loadSkippedRecheckSkills } from "../learner/_utils/load-skill-claims";
import { listPassedOverToRelearn } from "../learner/_utils/skill-claims";
import { gradeTypedItemAnswer } from "../learner/_utils/typed-grading";
import { ITEM_IMAGE_INCLUDE } from "../library/items/item-image";
import { ITEM_SET_INCLUDE } from "../library/items/item-sets";
import { applyDrillRules } from "../mistakes/drill-answer";
import { isLeftBlank } from "./_utils/net-score";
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
import { getBlockItemIds, readBlockPayload } from "./block-payload";
import { getHyperdriveLevel, scoreAnswers } from "./brain-power";
import { type StudyAnswerInput, type StudyAnswerResult } from "./contract";
import { shouldSuggestPause } from "./pause-suggestion";

async function isSkippedRecheck({
  item,
  placement,
  recheckItemIds,
  session,
}: {
  item: SessionItem;
  placement: boolean;
  recheckItemIds: readonly string[] | undefined;
  session: StudySessionRow;
}): Promise<boolean> {
  if (!placement || !session.goalId || !item.skillId) {
    return false;
  }

  if (recheckItemIds) {
    return recheckItemIds.includes(item.id);
  }

  const due = await loadSkippedRecheckSkills({
    goalId: session.goalId,
    localDate: session.localDate,
    skillIds: [item.skillId],
    userId: session.userId,
  });

  return due.has(item.skillId);
}

async function isPassedOverMiss({
  isCorrect,
  item,
  placement,
  session,
}: {
  isCorrect: boolean;
  item: SessionItem;
  placement: boolean;
  session: StudySessionRow;
}): Promise<boolean> {
  if (placement || isCorrect || !session.goalId || !item.skillId) {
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
  previous: Attempt | null;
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
  keepsStoredOrder,
  session,
  userId,
}: {
  answer: StudyAnswerInput["answer"];
  blockId: string;
  item: SessionItem;
  keepsStoredOrder?: boolean;
  session: StudySessionRow;
  userId: string;
}): Promise<GradedSessionAnswer> {
  const graded = gradeSessionAnswer({ answer, blockId, item, keepsStoredOrder });

  if (item.format !== "typed" || graded.isCorrect || !("text" in answer)) {
    return graded;
  }

  const verdict = await gradeTypedItemAnswer({
    item,
    practicedLanguage: session.goal?.targetLanguage ?? null,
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

  const [row, previous] = await Promise.all([
    prisma.item.findUnique({
      include: { ...ITEM_IMAGE_INCLUDE, ...ITEM_SET_INCLUDE },
      where: { id: input.itemId },
    }),
    prisma.attempt.findFirst({
      orderBy: [{ answeredAt: "desc" }, { id: "desc" }],
      where: {
        fromLesson: false,
        ...getSessionAttemptTarget(payload, input.itemId),
        studySessionId: sessionId,
        userId,
      },
    }),
  ]);

  const item = row ? parseSessionItem(row) : null;

  if (!row || !item) {
    return { status: "invalidItem" };
  }

  if (previous && block.kind !== "checkpoint") {
    return settleSavedSessionRecheck({ attempt: previous, session, timeZone: input.timeZone }).then(
      () => ({ status: "alreadyAnswered" as const }),
    );
  }

  const storedAnswer = getStoredCheckpointAnswer({ block, previous });

  const graded = storedAnswer
    ? gradeSessionAnswer({
        answer: storedAnswer,
        blockId: block.id,
        item,
        keepsStoredOrder: !payload.shufflesOptions,
      })
    : await gradeStudyAnswer({
        answer: input.answer,
        blockId: block.id,
        item,
        keepsStoredOrder: !payload.shufflesOptions,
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

  const placement = payload.placementItemIds.includes(item.id);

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
      placement,
      session,
    }),
    placement,
    recheck: await isSkippedRecheck({
      item,
      placement,
      recheckItemIds: payload.placementRecheckItemIds,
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
      setId: row.setId,
    }),
    loadAnswerReinforcement({ block, userId }),
  ]);

  const { streak } = scoreAnswers({ answers });

  return {
    feedback: {
      blank: isLeftBlank({ answer: recorded.attempt.answer, itemId: item.id, payload }),
      correctAnswer: isCheckpoint ? null : graded.correctAnswer,
      explanation: isCheckpoint ? null : graded.explanation,
      hyperdrive: { level: getHyperdriveLevel(streak), streak },
      isCorrect: recorded.attempt.isCorrect,
      mistakeFixed: drill !== undefined && recorded.fixedMistakeIds.includes(drill.mistakeId),
      pauseSuggested: shouldSuggestPause(answers.map((answer) => answer.isCorrect)),
      reinforcementLessons,
      savedToNotebook: recorded.mistake !== null,
      transcript,
      trap: isCheckpoint ? null : drilled.trap,
      workedSteps: isCheckpoint ? [] : graded.workedSteps,
    },
    status: "ready",
  };
}
