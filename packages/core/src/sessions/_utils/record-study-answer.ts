import { type AttemptEvidence, type StudySessionBlock } from "@zoonk/db";
import { getAnswerTimeZone } from "../../learner/_utils/owned-goal";
import { type LearnerAnswer } from "../../learner/record-learner-answer";
import { type applyDrillRules } from "../../mistakes/drill-answer";
import {
  type WordBoard,
  getLessonQuestion,
  getWordBoard,
  readBlockPayload,
} from "../block-payload";
import { type StudyAnswerInput } from "../contract";
import { loadLessonMiss } from "./lesson-question";
import { recordSessionAttempt } from "./record-session-attempt";
import { type GradedSessionAnswer, type SessionItem } from "./session-items";
import { settleSavedSessionRecheck } from "./settle-saved-session-recheck";
import { type StudySessionRow } from "./study-session-access";
import { scheduleMeanings } from "./word-board";

type StudyAnswerRecord = {
  block: StudySessionBlock;
  /** A net-scored statement left blank: no notebook entry, since it isn't a mistake. */
  blank: boolean;
  drilled: ReturnType<typeof applyDrillRules>;
  graded: GradedSessionAnswer;
  input: StudyAnswerInput;
  item: SessionItem;
  passedOverMiss: boolean;
  session: StudySessionRow;
  sessionId: string;
  userId: string;
};

/** A net-scored blank says nothing about what the learner can do alone. */
export function getStudyAnswerEvidence({
  blank,
}: Pick<StudyAnswerRecord, "blank">): AttemptEvidence | null {
  return blank ? null : "independent";
}

/** Learning misses on unconfirmed known topics restore their lessons. */
export async function recordStudyAnswer({
  blank,
  block,
  drilled,
  graded,
  input,
  item,
  passedOverMiss,
  session,
  sessionId,
  userId,
}: StudyAnswerRecord) {
  const timeZone = getAnswerTimeZone({ goal: session.goal, timeZone: input.timeZone });

  const payload = readBlockPayload(block);
  const board = getWordBoard(payload, item.id);

  const lessonQuestion = getLessonQuestion(payload, item.id);

  const corrected =
    graded.correction !== undefined &&
    (board !== null ||
      (block.kind === "review" &&
        payload.capsules.some((capsule) => capsule.itemIds.includes(item.id))));

  const restore = passedOverMiss && !corrected;

  const learnerAnswer = {
    answer: { ...graded.recorded, ...(restore && { passedOverMiss: true }) },
    evidence: corrected ? "guided" : getStudyAnswerEvidence({ blank }),
    graded: {
      durationMs: input.durationMs,
      isCorrect: drilled.isCorrect || corrected,
      score: corrected ? graded.correction : null,
    },
    itemId: item.id,
    language: item.language,
    mistake: lessonQuestion
      ? await loadLessonMiss({ graded, question: lessonQuestion, userId })
      : getBankMistake({ blank, board, graded }),
    purpose: "learning",
    skillId: board ? null : item.skillId,
    studySessionId: sessionId,
    timeZone,
    userId,
  } satisfies LearnerAnswer;

  const claimed = await recordSessionAttempt({
    blockId: block.id,
    input: learnerAnswer,
    withAnswer: board
      ? (tx, attempt) =>
          scheduleMeanings({
            answer: input.answer,
            attempt,
            board,
            correctAnswer: graded.correctAnswer,
            tx,
          })
      : undefined,
  });

  if (claimed.status !== "ready") {
    return claimed;
  }

  if (!claimed.created) {
    return { created: false, recorded: claimed.recorded, status: "ready" as const };
  }

  const { recorded } = claimed;

  if (restore) {
    await settleSavedSessionRecheck({ attempt: recorded.attempt, session });
  }

  return { created: true, recorded, status: "ready" as const };
}

function getBankMistake({
  blank,
  board,
  graded,
}: Pick<StudyAnswerRecord, "blank" | "graded"> & { board: WordBoard | null }) {
  if (blank || board) {
    return null;
  }

  return { questionText: graded.snapshot.question, snapshot: graded.snapshot };
}
