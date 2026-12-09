"use server";

import { postAsLearner } from "@/lib/api/learner-api";
import { chooseExamOption } from "@zoonk/core/exams/choices/choose-exam-option";
import { examChoiceInputSchema } from "@zoonk/core/exams/choices/exam-choice-contract";
import { changeGoalPath } from "@zoonk/core/plans/change-goal-plan";
import { decidePathChange, decidePlanChange } from "@zoonk/core/plans/decide-plan-change";
import { getGoalPath } from "@zoonk/core/plans/get-goal-plan";
import { unlessPlanConflict } from "@zoonk/core/plans/plan-conflict";
import { planChangeInputSchema } from "@zoonk/core/plans/plan-contract";
import {
  type PlanChangeAnswer,
  planChangeDecisionInputSchema,
} from "@zoonk/core/plans/plan-decision-contract";
import { type PathChangeView } from "@zoonk/core/plans/plan-path-view-contract";
import { planToolChoiceInputSchema } from "@zoonk/core/plans/plan-tool-choice-contract";
import { type PlanChangeView } from "@zoonk/core/plans/plan-view-contract";
import { previewPathChange } from "@zoonk/core/plans/preview-plan-change";
import { type PathChangePreview, type PlanChangeReply } from "@zoonk/learn/journey/journey-screen";
import { refresh } from "next/cache";
import { z } from "zod";

/** The saved change as the Plan words it, with its effect and whether it can be undone. */
async function readChange(goalId: string, changeId: string): Promise<PathChangeView | null> {
  const result = await getGoalPath(goalId);

  return result.status === "ready"
    ? (result.plan.changes.find((change) => change.id === changeId) ?? null)
    : null;
}

export async function changePlanAction(
  goalId: string,
  operations: unknown,
): Promise<PlanChangeReply | null> {
  const input = planChangeInputSchema.safeParse({ operations });

  if (!input.success) {
    return null;
  }

  const result = await changeGoalPath({ goalId, input: input.data });

  // Such as a choice another device already made, or one the plan no longer allows: the page reads
  // the plan again, so it offers only what the plan still allows.
  if (result.status === "unchanged" || result.status === "invalid") {
    refresh();
    return { status: result.status === "unchanged" ? "unchanged" : "refused" };
  }

  return result.status === "applied"
    ? { change: await readChange(goalId, result.changeId), status: "applied" }
    : null;
}

/** Nothing is saved, so it's safe to ask while the learner weighs their choice. */
export async function previewPlanChangeAction(
  goalId: string,
  operations: unknown,
): Promise<PathChangePreview | null> {
  const input = planChangeInputSchema.safeParse({ operations });

  if (!input.success) {
    return null;
  }

  const result = await unlessPlanConflict(() => previewPathChange({ goalId, input: input.data }));
  return result?.status === "ready" ? result.preview : null;
}

export async function answerPlanChangeAction(
  goalId: string,
  { changeId, quote, status, surface }: PlanChangeAnswer,
): Promise<PlanChangeView | null> {
  const input = planChangeDecisionInputSchema.safeParse({ quote: quote ?? null, status, surface });

  if (!input.success) {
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
  { changeId, quote, status }: PlanChangeAnswer,
): Promise<boolean> {
  const input = planChangeDecisionInputSchema.safeParse({ quote: quote ?? null, status });

  if (!input.success) {
    return false;
  }

  const result = await decidePathChange({ changeId, decision: input.data, goalId });
  return result.status === "updated";
}

const toolChoiceWritingSchema = z.object({ generationId: z.string() });

/** The API starts the run writing a setup lesson nobody has needed yet, so the choice goes through it. */
export async function choosePlanToolsAction(
  goalId: string,
  input: unknown,
): Promise<boolean | { generationId: string }> {
  const parsed = planToolChoiceInputSchema.safeParse(input);

  if (!parsed.success) {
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
): Promise<{ change: PathChangeView | null } | null> {
  const parsed = examChoiceInputSchema.safeParse(input);

  if (!parsed.success) {
    return null;
  }

  const result = await unlessPlanConflict(() => chooseExamOption({ goalId, input: parsed.data }));

  if (result?.status !== "applied") {
    return null;
  }

  return { change: result.change && (await readChange(goalId, result.change.id)) };
}

export async function continueNextLevelAction(goalId: string): Promise<boolean> {
  const response = await postAsLearner({
    path: `/v1/goals/${encodeURIComponent(goalId)}/next-level`,
  });

  return response.ok;
}
