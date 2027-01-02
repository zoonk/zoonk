import { revalidateCacheTags } from "../../cache/revalidate-cache-tags";
import "server-only";
import { getLearnerModelCacheTag } from "../../cache/tags";
import { getEntitlementViewer } from "../../entitlements/_utils/entitlement-viewer";
import { getExamPrepAccess } from "../../entitlements/limits";
import { findOwnedGoal } from "../../learner/_utils/owned-goal";
import { ensureGoalExamWords } from "../../library/exams/words/ensure-exam-words";
import { loadSubmittedName } from "../../library/exams/words/submitted-names";
import { type WritingNeedsChoice } from "../essays/writing-contract";
import {
  type AnytimeMockSetup,
  findRunningAnytimeMock,
  loadAnytimeMockSetup,
} from "./_utils/anytime-mock-setup";
import { type CreateAnytimeMockResult, createAnytimeMock } from "./_utils/create-anytime-mock";
import { type AnytimeMockInput } from "./mock-contract";
import { findMockOption } from "./mock-options";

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
  const option = findMockOption({ options: setup.options, shape: input.shape });
  const { area } = input.shape;

  if (option || !area || !goal.examBlueprintId) {
    return option;
  }

  const word = await loadSubmittedName({
    examBlueprintId: goal.examBlueprintId,
    language: goal.language,
  });

  return findMockOption({ options: setup.options, shape: { ...input.shape, area: word(area) } });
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

  const viewer = await getEntitlementViewer({ goalId });

  if (!viewer) {
    return { status: "unauthorized" };
  }

  if (!getExamPrepAccess(viewer.tier).includesMockExams) {
    return { status: "plusRequired" };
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
