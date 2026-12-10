import "server-only";
import { type SpokenTake, type TransactionClient } from "@zoonk/db";
import { reportFailure } from "@zoonk/utils/logger";
import { claimHeldTake } from "../../../spoken-takes/_utils/held-takes";
import { pronunciationAnswerSchema, writePronunciationAnswer } from "./record-pronunciation-answer";

export async function countHeldReviewTake(tx: TransactionClient, take: SpokenTake) {
  if (!(await claimHeldTake(tx, take.id))) {
    return null;
  }

  const answer = pronunciationAnswerSchema.safeParse(take.context);

  if (!answer.success) {
    reportFailure("Held spoken take can't be read, so it's dropped", {
      error: answer.error,
      tags: { "spoken-take.id": take.id },
    });

    return { events: [] };
  }

  const answered = await writePronunciationAnswer(tx, {
    answer: answer.data,
    attemptId: take.id,
    reviewId: take.questionId,
    userId: take.userId,
  });

  return answered ?? { events: [] };
}
