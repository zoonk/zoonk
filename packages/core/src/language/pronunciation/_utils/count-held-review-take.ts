import "server-only";
import { type SpokenTake, type TransactionClient } from "@zoonk/db";
import { logError } from "@zoonk/utils/logger";
import { claimHeldTake } from "../../../spoken-takes/_utils/held-takes";
import { pronunciationAnswerSchema, writePronunciationAnswer } from "./record-pronunciation-answer";

export async function countHeldReviewTake(tx: TransactionClient, take: SpokenTake) {
  if (!(await claimHeldTake(tx, take.id))) {
    return null;
  }

  const answer = pronunciationAnswerSchema.safeParse(take.context);

  if (!answer.success) {
    logError(`[spokenTakes] Held take ${take.id} can't be read, so it's dropped:`, answer.error);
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
