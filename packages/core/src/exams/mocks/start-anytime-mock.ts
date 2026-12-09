import { revalidateCacheTags } from "../../cache/revalidate-cache-tags";
import "server-only";
import { getLearnerModelCacheTag } from "../../cache/tags";
import { findOwnedGoal } from "../../learner/_utils/owned-goal";
import { ensureGoalExamWords } from "../../library/exams/words/ensure-exam-words";
import { type WritingNeedsChoice } from "../essays/writing-contract";
import { getAnytimeMockAccess } from "./_utils/anytime-mock-access";
import {
  findRunningAnytimeMock,
  loadAnytimeMockSetup,
  resolveAnytimeOption,
} from "./_utils/anytime-mock-setup";
import { type CreateAnytimeMockResult, createAnytimeMock } from "./_utils/create-anytime-mock";
import { type AnytimeMockInput } from "./mock-contract";

export type StartAnytimeMockResult =
  | WritingNeedsChoice
  | CreateAnytimeMockResult
  | {
      status:
        | "goalNotActive"
        | "invalidOption"
        | "notExam"
        | "notFound"
        | "plusRequired"
        | "unauthorized";
    };

/**
 * Starts a mock from the Plan, whenever the learner wants one. Every mock is the exam's real paper:
 * a day's whole sitting with its real clock, so any shorter shape is `invalidOption`.
 */
export async function startAnytimeMock({
  goalId,
  input,
}: {
  goalId: string;
  input: AnytimeMockInput;
}): Promise<StartAnytimeMockResult> {
  const owned = await findOwnedGoal(goalId);

  if (owned.status !== "ready") {
    return owned;
  }

  const { goal, userId } = owned;

  if (goal.kind !== "exam") {
    return { status: "notExam" };
  }

  if (goal.status !== "active") {
    return { status: "goalNotActive" };
  }

  const access = await getAnytimeMockAccess(goal);

  if (access !== "open") {
    return { status: access };
  }

  await ensureGoalExamWords(goal);
  const setup = await loadAnytimeMockSetup({ goal, wording: "store" });
  const option = resolveAnytimeOption({ choice: input, setup });

  if (option?.availability) {
    const running = await findRunningAnytimeMock({ goalId, userId });
    return running ? { id: running.id, status: "running" } : option.availability;
  }

  const asksNothing = option?.questions === 0 && option.written.length === 0;

  if (!option || asksNothing) {
    return { status: "invalidOption" };
  }

  const result = await createAnytimeMock({ goal, option, setup, userId });

  if (result.status === "started" || result.status === "preparing") {
    revalidateCacheTags([getLearnerModelCacheTag(userId)]);
  }

  return result;
}
