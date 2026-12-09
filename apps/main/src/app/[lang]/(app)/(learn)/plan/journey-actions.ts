"use server";

import { postAsLearner } from "@/lib/api/learner-api";
import { logRefusedInput } from "@/lib/refused-input";
import { chooseExamOption } from "@zoonk/core/exams/choices/choose-exam-option";
import { examChoiceInputSchema } from "@zoonk/core/exams/choices/exam-choice-contract";
import { changeGoalPlan } from "@zoonk/core/plans/change-goal-plan";
import { decidePlanChange } from "@zoonk/core/plans/decide-plan-change";
import { unlessPlanConflict } from "@zoonk/core/plans/plan-conflict";
import { planChangeInputSchema } from "@zoonk/core/plans/plan-contract";
import {
  type PlanChangeAnswer,
  planChangeDecisionInputSchema,
} from "@zoonk/core/plans/plan-decision-contract";
import { type PlanChangePreview } from "@zoonk/core/plans/plan-preview-contract";
import { planToolChoiceInputSchema } from "@zoonk/core/plans/plan-tool-choice-contract";
import { type PlanChangeView } from "@zoonk/core/plans/plan-view-contract";
import { previewPlanChange } from "@zoonk/core/plans/preview-plan-change";
import { type PlanChangeReply } from "@zoonk/learn/journey/journey-screen";
import { refresh } from "next/cache";
import { z } from "zod";

export async function changePlanAction(
  goalId: string,
  operations: unknown,
): Promise<PlanChangeReply | null> {
  const input = planChangeInputSchema.safeParse({ operations });

  if (!input.success) {
    logRefusedInput("changePlanAction", input.error);
    return null;
  }

  const result = await changeGoalPlan({ goalId, input: input.data });

  // Such as an offer another device already accepted, or one its change no longer allows: the page
  // reads the plan again, so it offers only what the plan still allows.
  if (result.status === "unchanged" || result.status === "invalid") {
    refresh();
  }

  if (result.status === "unchanged") {
    return {
      date: result.date ?? null,
      minutes: result.minutes ?? null,
      reason: result.reason,
      status: "unchanged",
    };
  }

  if (result.status === "invalid") {
    return { status: "refused" };
  }

  if (result.status !== "applied") {
    return null;
  }

  return { change: result.change, status: "applied" };
}

/** Nothing is saved, so it's safe to ask while the learner weighs their choice. */
export async function previewPlanChangeAction(
  goalId: string,
  operations: unknown,
): Promise<PlanChangePreview | null> {
  const input = planChangeInputSchema.safeParse({ operations });

  if (!input.success) {
    logRefusedInput("previewPlanChangeAction", input.error);
    return null;
  }

  const result = await unlessPlanConflict(() => previewPlanChange({ goalId, input: input.data }));
  return result?.status === "ready" ? result.preview : null;
}

export async function answerPlanChangeAction(
  goalId: string,
  { changeId, quote, status, surface }: PlanChangeAnswer,
): Promise<PlanChangeView | null> {
  const input = planChangeDecisionInputSchema.safeParse({ quote: quote ?? null, status, surface });

  if (!input.success) {
    logRefusedInput("answerPlanChangeAction", input.error);
    return null;
  }

  const result = await unlessPlanConflict(() =>
    decidePlanChange({ changeId, goalId, input: input.data }),
  );

  if (result?.status !== "updated") {
    return null;
  }

  return result.change;
}

export async function decidePlanChangeAction(
  goalId: string,
  answer: PlanChangeAnswer,
): Promise<boolean> {
  return (await answerPlanChangeAction(goalId, answer)) !== null;
}

const toolChoiceWritingSchema = z.object({ generationId: z.string() });

/** The API starts the run writing a setup lesson nobody has needed yet, so the choice goes through it. */
export async function choosePlanToolsAction(
  goalId: string,
  input: unknown,
): Promise<boolean | { generationId: string }> {
  const parsed = planToolChoiceInputSchema.safeParse(input);

  if (!parsed.success) {
    logRefusedInput("choosePlanToolsAction", parsed.error);
    return false;
  }

  const response = await postAsLearner({
    body: parsed.data,
    path: `/v1/goals/${encodeURIComponent(goalId)}/plan/tool-choices`,
  });

  return response.ok && (toolChoiceWritingSchema.safeParse(response.json).data ?? true);
}

export async function chooseExamOptionAction(
  goalId: string,
  input: unknown,
): Promise<{ change: PlanChangeView | null } | null> {
  const parsed = examChoiceInputSchema.safeParse(input);

  if (!parsed.success) {
    logRefusedInput("chooseExamOptionAction", parsed.error);
    return null;
  }

  const result = await unlessPlanConflict(() => chooseExamOption({ goalId, input: parsed.data }));

  return result?.status === "applied" ? { change: result.change } : null;
}

export async function continueNextLevelAction(goalId: string): Promise<boolean> {
  const response = await postAsLearner({
    path: `/v1/goals/${encodeURIComponent(goalId)}/next-level`,
  });

  return response.ok;
}
