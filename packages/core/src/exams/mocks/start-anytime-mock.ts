import { revalidateCacheTags } from "../../cache/revalidate-cache-tags";
import "server-only";
import { getLearnerModelCacheTag } from "../../cache/tags";
import { findOwnedGoal } from "../../learner/_utils/owned-goal";
import { ensureGoalExamWords } from "../../library/exams/words/ensure-exam-words";
import { loadExamWords } from "../../library/exams/words/exam-words-store";
import { type WritingNeedsChoice } from "../essays/writing-contract";
import { getAnytimeMockAccess } from "./_utils/anytime-mock-access";
import {
  type AnytimeMockSetup,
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

/** Options loaded before the exam's first words still name a subject the way its documents do. */
async function resolveChosenOption({
  goal,
  input,
  setup,
}: {
  goal: { examBlueprintId: string | null; language: string };
  input: AnytimeMockInput;
  setup: AnytimeMockSetup;
}) {
  const option = resolveAnytimeOption({ choice: input, setup });
  const { area } = input.shape;

  if (option || !area || !goal.examBlueprintId) {
    return option;
  }

  const words = await loadExamWords({
    examBlueprintId: goal.examBlueprintId,
    language: goal.language,
  });

  const worded = Object.hasOwn(words, area) ? words[area] : null;

  return worded
    ? resolveAnytimeOption({ choice: { shape: { ...input.shape, area: worded } }, setup })
    : null;
}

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
  const option = await resolveChosenOption({ goal, input, setup });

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
