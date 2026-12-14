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

/**
 * A full mock hands in a few hundred answers. Each transaction holds the learner's locks, so it
 * records a few at a time and other writes for this learner wait well under their own timeout.
 */
const ANSWERS_PER_TRANSACTION = 20;

type PersistedAnswer = Awaited<ReturnType<typeof persistLearnerAnswer>>;

function recordBatch(userId: string, inputs: readonly LearnerAnswer[]) {
  return prisma.$transaction(async (transaction) => {
    await markLearnerChanged(transaction, { planInputs: true, userId });

    const lookups = await loadAnswerLookups({
      skillIds: inputs.flatMap((input) => (input.skillId ? [input.skillId] : [])),
      transaction,
      userId,
    });

    return inputs.reduce<Promise<PersistedAnswer[]>>(
      async (previous, input) => [
        ...(await previous),
        await persistLearnerAnswer({ input, lookups, transaction }),
      ],
      Promise.resolve([]),
    );
  });
}

/**
 * Commits one learner's answers and notebook changes in order, so consecutive answers on one skill
 * update its memory in turn. Checkpoint writers use their enclosing transaction instead.
 */
export async function recordLearnerAnswers(
  inputs: readonly LearnerAnswer[],
): Promise<RecordedLearnerAnswer[]> {
  const [first] = inputs;

  if (!first) {
    return [];
  }

  const { userId } = first;

  const batches = Array.from(
    { length: Math.ceil(inputs.length / ANSWERS_PER_TRANSACTION) },
    (_, index) =>
      inputs.slice(index * ANSWERS_PER_TRANSACTION, (index + 1) * ANSWERS_PER_TRANSACTION),
  );

  return batches.reduce<Promise<RecordedLearnerAnswer[]>>(async (previous, batch) => {
    const recorded = await previous;
    const persisted = await recordBatch(userId, batch);

    publishLearnerAnswer({ events: persisted.flatMap(({ events }) => events), userId });

    return [...recorded, ...persisted.map((answer) => answer.recorded)];
  }, Promise.resolve([]));
}
