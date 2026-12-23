import { safeAsync } from "@zoonk/utils/error";
import { readGoalLearnerStep } from "../goals/steps/goal-lookahead-steps";

/**
 * A guest who makes an account while a run writes for them takes the goal and everything saved so
 * far along, and saving more as the guest fails. `again` then does the rest as the account, which
 * reads its inputs again. Any other failure is thrown as it came. An account never becomes another
 * one, so this happens once in a goal's life.
 */
export async function asGoalLearner<T>({
  again,
  goalId,
  run,
  userId,
}: {
  again: (accountId: string) => Promise<T>;
  goalId: string;
  run: () => Promise<T>;
  /** Who `run` writes for. */
  userId: string;
}): Promise<T> {
  const { data, error } = await safeAsync(run);

  if (!error) {
    return data;
  }

  const learner = await readGoalLearnerStep(goalId);

  if (!learner || learner.userId === userId) {
    throw error;
  }

  return again(learner.userId);
}
