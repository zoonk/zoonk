import "server-only";
import { tables } from "@zoonk/db";
import { isJsonObject } from "@zoonk/utils/json";
import { z } from "zod";
import { unchanged, writeLearnerChange } from "../../../learner/_utils/write-learner-change";
import { publishLearnerAnswer } from "../../../learner/record-learner-answer";
import {
  DISPUTED_REVIEW_GRADE,
  gradedRecordingSchema,
  holdSpokenTake,
} from "../../../spoken-takes/_utils/held-takes";
import {
  type PronunciationAnswerGrade,
  pronunciationAnswerGradeSchema,
} from "../pronunciation-contract";
import { findFinishedPronunciationRound } from "./finished-round";
import {
  type PronunciationAnswer,
  pronunciationAnswerSchema,
  writePronunciationAnswer,
} from "./record-pronunciation-answer";

/**
 * The answer, the word's next review and the saved grade commit together, so a retry of the same
 * recording finds the grade and never records or schedules it twice.
 */
async function recordTake({
  answer,
  recordingId,
  reviewId,
  take,
  userId,
}: {
  answer: PronunciationAnswer;
  recordingId: string;
  reviewId: string;
  take: Pick<HeardTake, "pieces">;
  userId: string;
}): Promise<PronunciationAnswerGrade | null> {
  const counted = await writeLearnerChange({ planInputs: true, userId }, async (tx) => {
    if (await findFinishedPronunciationRound({ roundId: answer.roundId, tx, userId })) {
      return unchanged(null);
    }

    const answered = await writePronunciationAnswer(tx, {
      answer,
      attemptId: recordingId,
      reviewId,
      userId,
    });

    const saved = {
      attemptId: answered?.recorded.attempt.id ?? recordingId,
      disputeId: null,
      isCorrect: answer.isCorrect,
      pieces: take.pieces,
    };

    await tx
      .insert(tables.modelGrades)
      .values({
        id: recordingId,
        questionId: reviewId,
        result: { grade: saved, status: "graded" },
        userId,
      })
      .onConflictDoUpdate({
        set: { result: { grade: saved, status: "graded" } },
        target: tables.modelGrades.id,
      });

    return { events: answered?.events ?? [], grade: saved };
  });

  if (counted) {
    publishLearnerAnswer({ events: counted.events, userId });
  }

  return counted?.grade ?? null;
}

/**
 * A take's verdict as the grade saves it before the take counts or is held: a retry of the same
 * recording replays it, so a take held as wrong is never graded again into a different verdict.
 */
export const heardTakeSchema = z.object({
  answer: pronunciationAnswerSchema,
  pieces: pronunciationAnswerGradeSchema.shape.pieces,
  recording: gradedRecordingSchema,
  status: z.literal("heard"),
  words: z.array(z.record(z.string(), z.json())),
});

type HeardTake = z.infer<typeof heardTakeSchema>;

/** A wrong take is held, so the learner can say they said it right before it counts. */
export async function recordOrHoldTake({
  heard,
  recordingId,
  review,
  sentence,
  userId,
}: {
  heard: HeardTake;
  recordingId: string;
  review: { id: string; language: string; userLanguage: string; word: { word: string } };
  sentence: { sentence: string };
  userId: string;
}): Promise<PronunciationAnswerGrade | null> {
  if (heard.answer.isCorrect) {
    return recordTake({
      answer: heard.answer,
      recordingId,
      reviewId: review.id,
      take: heard,
      userId,
    });
  }

  const { goalId, ...answer } = heard.answer;

  const held = await holdSpokenTake({
    canHold: async (tx) => {
      const saved = await tx.query.modelGrades.findFirst({ where: { id: recordingId } });

      if (isJsonObject(saved?.result) && saved.result.status === DISPUTED_REVIEW_GRADE.status) {
        return false;
      }

      return !(await findFinishedPronunciationRound({ roundId: answer.roundId, tx, userId }));
    },
    context: answer,
    focusWord: review.word.word,
    id: recordingId,
    language: review.language,
    questionId: review.id,
    recording: heard.recording,
    roundId: answer.roundId,
    saidAt: new Date(answer.answeredAt),
    startsPractice: goalId ? { goalId, timeZone: answer.timeZone } : undefined,
    surface: "review",
    targetText: sentence.sentence,
    transcript: answer.transcript,
    userId,
    userLanguage: review.userLanguage,
    words: heard.words,
  });

  if (held === "unavailable") {
    return null;
  }

  return {
    attemptId: recordingId,
    disputeId: held === "held" ? recordingId : null,
    isCorrect: false,
    pieces: heard.pieces,
  };
}
