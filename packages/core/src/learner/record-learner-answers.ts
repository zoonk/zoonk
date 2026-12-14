import "server-only";
import { prisma } from "@zoonk/db";
import { loadAnswerLookups } from "./_utils/answer-lookups";
import { markLearnerChanged } from "./_utils/mark-learner-changed";
import {
  type LearnerAnswer,
  type RecordedLearnerAnswer,
  persistLearnerAnswer,
  publishLearnerAnswer,
} from "./record-learner-answer";

/** A full mock hands in a few hundred answers at once; one transaction records them all. */
const ANSWERS_TIMEOUT_MS = 60_000;

/**
 * Commits one learner's answers and notebook changes together, in order, so consecutive answers on
 * one skill update its memory in turn. Checkpoint writers use their enclosing transaction instead.
 */
export async function recordLearnerAnswers(
  inputs: readonly LearnerAnswer[],
): Promise<RecordedLearnerAnswer[]> {
  const [first] = inputs;

  if (!first) {
    return [];
  }

  const { userId } = first;

  const persisted = await prisma.$transaction(
    async (transaction) => {
      await markLearnerChanged(transaction, { planInputs: true, userId });

      const lookups = await loadAnswerLookups({
        skillIds: inputs.flatMap((input) => (input.skillId ? [input.skillId] : [])),
        transaction,
        userId,
      });

      return inputs.reduce<Promise<Awaited<ReturnType<typeof persistLearnerAnswer>>[]>>(
        async (previous, input) => [
          ...(await previous),
          await persistLearnerAnswer({ input, lookups, transaction }),
        ],
        Promise.resolve([]),
      );
    },
    { timeout: ANSWERS_TIMEOUT_MS },
  );

  publishLearnerAnswer({ events: persisted.flatMap(({ events }) => events), userId });

  return persisted.map(({ recorded }) => recorded);
}
