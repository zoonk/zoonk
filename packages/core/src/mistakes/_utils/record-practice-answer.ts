import "server-only";
import { type Attempt, type TransactionClient } from "@zoonk/db";
import { recordAnswerOnce } from "../../learner/_utils/answer-once";
import { type LearnerAnswer } from "../../learner/record-learner-answer";
import { refuseClosedMistake } from "./practice-claim";

export function recordPracticeAnswer({
  answer,
  mistakeId,
  run,
  saved,
  withAnswer,
}: {
  answer: Omit<LearnerAnswer, "practicedMistakeId" | "purpose">;
  mistakeId: string;
  run?: { blockId?: string };
  saved?: Attempt | null;
  withAnswer?: (transaction: TransactionClient, attempt: Attempt) => Promise<void>;
}) {
  if (saved) {
    return Promise.resolve({ saved, status: "saved" as const });
  }

  return recordAnswerOnce({
    answer: { ...answer, practicedMistakeId: mistakeId, purpose: "learning" },
    refuse: refuseClosedMistake({ mistakeId, run, userId: answer.userId }),
    withAnswer,
  });
}
