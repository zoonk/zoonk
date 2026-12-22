import "server-only";
import { type Attempt, type TransactionClient } from "@zoonk/db";
import { getString } from "@zoonk/utils/json";
import { type AnalyticsPlatform } from "../../analytics/shared-properties";
import { keepMissedRuleQuestion } from "../../language/patterns/mistake-rules";
import { recordAnswerOnce } from "../../learner/_utils/answer-once";
import { type LearnerAnswer } from "../../learner/record-learner-answer";
import { type MistakePracticeAnswerInput } from "../contract";
import { refuseClosedMistake } from "./practice-claim";
import { recordRoundStep } from "./practice-round";

export function recordPracticeAnswer({
  answer,
  claimHeld,
  debrief,
  mistakeId,
  platform,
  run,
  saved,
  withAnswer,
}: {
  answer: Omit<LearnerAnswer, "practicedMistakeId" | "purpose">;
  /** Refuses first, under the learner's lock, such as a held take another write already took. */
  claimHeld?: (transaction: TransactionClient) => Promise<string | null>;
  debrief?: boolean;
  mistakeId: string;
  platform?: AnalyticsPlatform | null;
  run?: MistakePracticeAnswerInput["run"];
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
    refuse: async (transaction: TransactionClient) => {
      const refused = (await claimHeld?.(transaction)) ?? (await refuseClosed(transaction));

      if (refused) {
        return refused;
      }

      const savedStep = await recordRoundStep(transaction, {
        answerId: answer.attemptId ?? null,
        debrief,
        mistakeId,
        run,
        userId: answer.userId,
      });

      return savedStep ? null : "closed";
    },
    withAnswer: async (transaction, attempt) => {
      await withAnswer?.(transaction, attempt);
      const ruleId = getString(attempt.answer, "practiceRuleId");

      if (ruleId && !attempt.isCorrect) {
        const { id: attemptId, userId } = attempt;
        await keepMissedRuleQuestion(transaction, { attemptId, ruleId, userId });
      }
    },
  });
}
