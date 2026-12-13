import "server-only";
import { type Attempt, type TransactionClient } from "@zoonk/db";
import { type AnalyticsPlatform } from "../../analytics/shared-properties";
import { recordAnswerOnce } from "../../learner/_utils/answer-once";
import { type LearnerAnswer } from "../../learner/record-learner-answer";
import { refuseClosedMistake } from "./practice-claim";

export function recordPracticeAnswer({
  answer,
  claimHeld,
  mistakeId,
  platform,
  run,
  saved,
  withAnswer,
}: {
  answer: Omit<LearnerAnswer, "practicedMistakeId" | "purpose">;
  /** Refuses first, under the learner's lock, such as a held take another write already took. */
  claimHeld?: (transaction: TransactionClient) => Promise<string | null>;
  mistakeId: string;
  platform?: AnalyticsPlatform | null;
  run?: { blockId?: string; goalId?: string };
  saved?: Attempt | null;
  withAnswer?: (transaction: TransactionClient, attempt: Attempt) => Promise<void>;
}) {
  if (saved) {
    return Promise.resolve({ saved, status: "saved" as const });
  }

  const refuseClosed = refuseClosedMistake({ mistakeId, run, userId: answer.userId });

  return recordAnswerOnce({
    answer: {
      ...answer,
      practicedMistakeId: mistakeId,
      purpose: "learning",
      startsPractice: run?.blockId || claimHeld ? undefined : { goalId: run?.goalId },
    },
    platform,
    refuse: async (transaction: TransactionClient) =>
      (await claimHeld?.(transaction)) ?? refuseClosed(transaction),
    withAnswer,
  });
}
