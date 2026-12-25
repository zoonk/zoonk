import "server-only";
import { type GoalPurpose } from "@zoonk/utils/goal-purpose";
import { z } from "zod";
import { formatUntrustedInput } from "../../evaluate/untrusted-input";
import { type AiGenerationContext } from "../../provenance/ai-generation-event";
import { type Reasoning, taskServiceTier } from "../../provider-options";
import { getPromptLanguageName } from "../_utils/prompt-language";
import { runObjectTask } from "../_utils/run-object-task";
import systemPrompt from "./goal-specificity.prompt.md";

/**
 * Onboarding waits on this call, and in the `goal-specificity` eval Muse Ember 1.1 was quicker and
 * cheaper than 1.0 and labeled every case right (9 Dec 2026). Luna is the only fallback, since
 * Haiku 5.5 kept a learner's own target in a shared goal (19 Dec 2026).
 */
const defaultModel = "meta/muse-ember-1.1";
const defaultReasoning: Reasoning = "none";
const fallbackModels = ["openai/gpt-6-luna"] as const;

export const goalSpecificitySchema = z.object({
  generalGoal: z.string().nullable(),
  personalDetails: z.array(z.string()),
  privateCourse: z.boolean(),
});

export type GoalSpecificitySchema = z.infer<typeof goalSpecificitySchema>;

export type GoalSpecificityParams = {
  /** The learner's words, then each question onboarding asked about them and the answer. */
  goal: string;
  /** What a learn goal is for, when the learner said it. */
  purpose?: GoalPurpose | null;
  language: string;
  model?: string;
  useFallback?: boolean;
  reasoning?: Reasoning;
  analytics?: AiGenerationContext;
};

function toGoalInput({
  goal,
  purpose,
}: Pick<GoalSpecificityParams, "goal" | "purpose">): Record<string, string> {
  return purpose ? { GOAL: goal, PURPOSE: purpose } : { GOAL: goal };
}

/** Only the yes-or-no part fits a classifier; the split itself needs generation. */
export const goalSpecificityClassifier = {
  question: {
    criteria: {
      false: "A general subject remains after removing personal details, so it can be shared.",
      true: "The subject itself is private to this learner, so nothing general remains to share.",
    },
    instructions: systemPrompt,
    type: "boolean",
  } as const,
  toInput: toGoalInput,
};

export async function classifyGoalSpecificity({
  analytics,
  goal,
  language,
  model = defaultModel,
  purpose,
  reasoning = defaultReasoning,
  useFallback = true,
}: GoalSpecificityParams) {
  const userPrompt = [
    `CONTENT_LANGUAGE: ${getPromptLanguageName({ language })}`,
    formatUntrustedInput(toGoalInput({ goal, purpose })),
  ].join("\n\n");

  const { provenance, result } = await runObjectTask({
    analytics,
    fallbackModels,
    model,
    reasoning,
    schema: goalSpecificitySchema,
    serviceTier: taskServiceTier("goal-specificity"),
    systemPrompt,
    task: "goal-specificity",
    useFallback,
    userPrompt,
  });

  return { data: result.output, provenance, systemPrompt, usage: result.usage, userPrompt };
}
