import { classifyQuestionGenerality } from "@zoonk/ai/tasks/explain/question-generality";
import "server-only";
import {
  type QuickExplanation,
  generateQuickExplanation,
} from "@zoonk/ai/tasks/explain/quick-explanation";
import { type ContentAnalytics, toContentAnalytics } from "../generation/content-analytics";
import { isUnsafePrompt } from "../identity/unsafe-prompt";
import { loadOwnMaterialText } from "../sources/own-material-text";
import { type ExplainGoal } from "./explain-goal";
import { type ExplanationStep, toExplanationSteps } from "./explanation-steps";

export type ExplanationProvenance = Awaited<
  ReturnType<typeof generateQuickExplanation>
>["provenance"];

export type RunScope = { analytics?: ContentAnalytics; workflowRunId: string };

/** The same check a goal's words get on `/start`, for a question sent straight to an explanation. */
export async function isUnsafeQuestion({ goal }: { goal: ExplainGoal }): Promise<boolean> {
  return isUnsafePrompt({ goalId: goal.id, prompt: goal.question, userId: goal.userId });
}

export async function writeExplanation({
  analytics,
  goal,
  ownerId,
  workflowRunId,
}: RunScope & { goal: ExplainGoal; ownerId: string | null }): Promise<{
  explanation: QuickExplanation;
  problems: string[];
  provenance: ExplanationProvenance;
  steps: ExplanationStep[];
}> {
  const material =
    goal.sourceIds.length > 0
      ? await loadOwnMaterialText({ query: goal.question, sourceIds: goal.sourceIds })
      : null;

  const { data, provenance } = await generateQuickExplanation({
    analytics: toContentAnalytics({ analytics, scope: { ownerId, teamId: null }, workflowRunId }),
    country: goal.country,
    language: goal.language,
    material,
    question: goal.question,
  });

  const { problems, steps } = toExplanationSteps(data);

  return { explanation: data, problems, provenance, steps };
}

export async function isGeneralQuestion(goal: ExplainGoal) {
  const { isGeneral } = await classifyQuestionGenerality({
    analytics: { contentScope: "personal", distinctId: goal.userId, goalId: goal.id },
    question: goal.question,
  });

  return isGeneral;
}
