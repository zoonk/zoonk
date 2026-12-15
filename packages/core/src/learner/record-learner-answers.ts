import "server-only";
import { prisma } from "@zoonk/db";
import { markLearnerChanged } from "./_utils/mark-learner-changed";
import {
  type LearnerAnswer,
  type RecordedLearnerAnswer,
  persistLearnerAnswers,
  publishLearnerAnswer,
} from "./record-learner-answer";

/**
 * Commits one learner's answers and notebook changes together, in order, so consecutive answers on
 * one skill update its memory in turn. A few reads and writes cover the whole batch, so even a
 * full mock holds the learner's lock briefly. Checkpoint writers use their enclosing transaction.
 */
export async function recordLearnerAnswers(
  inputs: readonly LearnerAnswer[],
): Promise<RecordedLearnerAnswer[]> {
  const userId = inputs[0]?.userId;

  if (!userId) {
    return [];
  }

  const persisted = await prisma.$transaction(async (transaction) => {
    await markLearnerChanged(transaction, { planInputs: true, userId });
    return persistLearnerAnswers({ inputs, transaction });
  });

  publishLearnerAnswer({ events: persisted.flatMap(({ events }) => events), userId });

  return persisted.map(({ recorded }) => recorded);
}
