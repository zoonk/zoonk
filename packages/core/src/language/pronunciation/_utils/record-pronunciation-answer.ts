import "server-only";
import { type TransactionClient, matching, tables } from "@zoonk/db";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { persistLearnerAnswer } from "../../../learner/record-learner-answer";
import { nextPronunciationReview } from "../pronunciation-rules";

/** Everything counting a pronunciation review's take reads, kept with a held take. */
export const pronunciationAnswerSchema = z.object({
  answeredAt: z.iso.datetime(),
  durationMs: z.number(),
  goalId: uuidSchema().optional(),
  isCorrect: z.boolean(),
  roundId: z.string(),
  score: z.number(),
  timeZone: z.string(),
  transcript: z.string(),
});

export type PronunciationAnswer = z.infer<typeof pronunciationAnswerSchema>;

/**
 * Records a review's take inside the caller's learner write and moves the review to its next day
 * from the time the take was said. Null when the review is gone.
 */
export async function writePronunciationAnswer(
  tx: TransactionClient,
  {
    answer,
    attemptId,
    reviewId,
    userId,
  }: { answer: PronunciationAnswer; attemptId: string; reviewId: string; userId: string },
) {
  const review = await tx.query.pronunciationReviews.findFirst({
    columns: { id: true, language: true, stage: true, userLanguage: true },
    where: { id: reviewId, userId },
  });

  if (!review) {
    return null;
  }

  const answeredAt = new Date(answer.answeredAt);

  const next = nextPronunciationReview({
    isCorrect: answer.isCorrect,
    now: answeredAt,
    stage: review.stage,
    timeZone: answer.timeZone,
  });

  const answered = await persistLearnerAnswer({
    input: {
      answer: {
        kind: "spoken",
        pronunciationReviewId: review.id,
        roundId: answer.roundId,
        transcript: answer.transcript,
      },
      answeredAt,
      attemptId,
      graded: { durationMs: answer.durationMs, isCorrect: answer.isCorrect, score: answer.score },
      language: review.userLanguage,
      purpose: "learning",
      startsPractice: answer.goalId ? { goalId: answer.goalId } : undefined,
      targetLanguage: review.language,
      timeZone: answer.timeZone,
      userId,
    },
    transaction: tx,
  });

  await tx
    .update(tables.pronunciationReviews)
    .set({ ...next, lastReviewedAt: answeredAt })
    .where(
      matching.pronunciationReviews({
        OR: [{ lastReviewedAt: { isNull: true } }, { lastReviewedAt: { lt: answeredAt } }],
        id: review.id,
      }),
    );

  return answered;
}
