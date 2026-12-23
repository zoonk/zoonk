"use server";

import { choosePathExamOption } from "@zoonk/core/exams/choices/choose-exam-option";
import { examChoiceInputSchema } from "@zoonk/core/exams/choices/exam-choice-contract";
import { addBackToPlan } from "@zoonk/core/plans/add-back-to-plan";
import { changeGoalPath } from "@zoonk/core/plans/change-goal-plan";
import { pathChangeInputSchema } from "@zoonk/core/plans/path-plan-contract";
import { decidePathChange } from "@zoonk/core/plans/path/decide-path-change";
import { previewPathChange } from "@zoonk/core/plans/path/edit-path";
import { planAdditionSchema } from "@zoonk/core/plans/plan-addition-contract";
import { unlessPlanConflict } from "@zoonk/core/plans/plan-conflict";
import {
  type PlanChangeAnswer,
  pathChangeDecisionInputSchema,
} from "@zoonk/core/plans/plan-decision-contract";
import { type PathChangeView } from "@zoonk/core/plans/plan-path-view-contract";
import {
  type PathChangePreview,
  type PlanChangeReply,
  type PlanDecideReply,
} from "@zoonk/learn/journey/journey-screen";
import { type PlanMissions } from "@zoonk/learn/plan/plan-context";
import { type Unchecked } from "@zoonk/utils/unchecked";
import { isUuid } from "@zoonk/utils/uuid";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { postAsLearner } from "../lib/api/learner-api";
import { logRefusedInput } from "../lib/refused-input";

export async function changePlanAction(
  goalId: Unchecked<string>,
  operations: unknown,
): Promise<PlanChangeReply | null> {
  const input = pathChangeInputSchema.safeParse({ operations });

  if (!input.success || !isUuid(goalId)) {
    await logRefusedInput("changePlanAction", input.error);
    return null;
  }

  const result = await unlessPlanConflict(() => changeGoalPath({ goalId, input: input.data }));

  if (!result) {
    return null;
  }

  if (result.status === "unchanged") {
    const { onboardingMissions } = result;
    return { onboardingMissions, reason: result.reason ?? null, status: "unchanged" };
  }

  // One the plan no longer allows: core expires the reads that offered it, which re-renders the page.
  if (result.status === "invalid") {
    return { status: "refused" };
  }

  return result.status === "applied"
    ? { change: result.change, onboardingMissions: result.onboardingMissions, status: "applied" }
    : null;
}

/**
 * Null when the row isn't back on the path; one already back counts as added. Core expires the
 * plan's reads, so the page this action answers with is the plan with the row back.
 */
export async function addBackToPlanAction(
  goalId: Unchecked<string>,
  key: unknown,
): Promise<PlanMissions | null> {
  const input = planAdditionSchema.safeParse({ key });

  if (!input.success || !isUuid(goalId)) {
    await logRefusedInput("addBackToPlanAction", input.error);
    return null;
  }

  const result = await addBackToPlan({ goalId, key: input.data.key });
  return result.status === "applied" ? { onboardingMissions: result.onboardingMissions } : null;
}

/** Nothing is saved, so it's safe to ask while the learner weighs their choice. */
export async function previewPlanChangeAction(
  goalId: Unchecked<string>,
  operations: unknown,
): Promise<PathChangePreview | null> {
  const input = pathChangeInputSchema.safeParse({ operations });

  if (!input.success || !isUuid(goalId)) {
    await logRefusedInput("previewPlanChangeAction", input.error);
    return null;
  }

  const result = await unlessPlanConflict(() => previewPathChange({ goalId, input: input.data }));
  return result?.status === "ready" ? result.preview : null;
}

const answerSchema = pathChangeDecisionInputSchema.extend({ changeId: uuidSchema() });

async function answerPlanChange(goalId: Unchecked<string>, answer: Unchecked<PlanChangeAnswer>) {
  const input = answerSchema.safeParse(answer);

  if (!input.success || !isUuid(goalId)) {
    await logRefusedInput("answerPlanChange", input.error);
    return null;
  }

  const { changeId, ...decision } = input.data;
  return decidePathChange({ changeId, decision, goalId });
}

/** The change as it stands after the answer; null when it wasn't saved. */
export async function answerPlanChangeAction(
  goalId: Unchecked<string>,
  answer: Unchecked<PlanChangeAnswer>,
): Promise<PathChangeView | null> {
  const result = await answerPlanChange(goalId, answer);
  return result?.status === "updated" ? result.change : null;
}

export async function decidePlanChangeAction(
  goalId: Unchecked<string>,
  answer: Unchecked<PlanChangeAnswer>,
): Promise<boolean> {
  return (await answerPlanChangeAction(goalId, answer)) !== null;
}

/** `refused`: the plan moved on since the change, so the answer no longer applies to it. */
export async function decidePlanAction(
  goalId: Unchecked<string>,
  answer: Unchecked<PlanChangeAnswer>,
): Promise<PlanDecideReply> {
  const result = await answerPlanChange(goalId, answer);

  if (result?.status === "updated") {
    return "saved";
  }

  return result?.status === "conflict" || result?.status === "gone" ? "refused" : null;
}

export async function chooseExamOptionAction(
  goalId: Unchecked<string>,
  input: unknown,
): Promise<(PlanMissions & { change: PathChangeView | null }) | null> {
  const parsed = examChoiceInputSchema.safeParse(input);

  if (!parsed.success || !isUuid(goalId)) {
    await logRefusedInput("chooseExamOptionAction", parsed.error);
    return null;
  }

  const result = await unlessPlanConflict(() =>
    choosePathExamOption({ goalId, input: parsed.data }),
  );

  return result?.status === "applied"
    ? { change: result.change, onboardingMissions: result.onboardingMissions }
    : null;
}

export async function continueNextLevelAction(goalId: Unchecked<string>): Promise<boolean> {
  if (!isUuid(goalId)) {
    return false;
  }

  const response = await postAsLearner({
    path: `/v1/goals/${encodeURIComponent(goalId)}/next-level`,
  });

  return response.ok;
}
