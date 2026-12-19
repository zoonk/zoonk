import "server-only";
import { type GoalPurpose } from "@zoonk/utils/goal-purpose";
import { Output, generateText } from "ai";
import { z } from "zod";
import { formatUntrustedInput } from "../../evaluate/untrusted-input";
import { type AiGenerationContext } from "../../provenance/ai-generation-event";
import { runTaskGeneration } from "../../provenance/run-task-generation";
import { type Reasoning, buildProviderOptions, taskServiceTier } from "../../provider-options";
import { getPromptLanguageName } from "../_utils/prompt-language";
import systemPrompt from "./goal-specificity.prompt.md";

/**
 * Onboarding waits on this call. On 21 cases (11 Nov 2026), Muse Ember without reasoning passed
 * every case at 0.91 s p50 for $0.13/1k; Haiku 5.5 scored 9.90 (it invented an occupation) at
 * 1.63 s for $0.08/1k, and a blind GPT-6.1 Sol read found 2 Ember wins and 19 ties. Ember's
 * provider refuses some hostile course requests, but Ember answered all 8 legitimate goals a filter
 * might misread, such as pentesting or lethal doses; Luna (9.71) falls back. Jev decided
 * all 21 at half Haiku's cost but can't write the shareable goal and the personal details apart.
 * Muse Ember 1.1 replaced 1.0 on 9 Dec 2026: on 35 cases it labeled 100% (1.0 98.6%) at 1.1 s
 * against 1.7 s p50 for $0.09 against $0.14/1k at list price.
 * On 19 Dec 2026 class tests and follow-up answers joined the cases (45, 3 runs each): Ember and
 * Luna split every one cleanly, while Haiku kept a learner's "80 points or more" target in a shared
 * Japanese goal and dropped the subject a follow-up answer named, so Luna is the only fallback.
 * With occasions (an interview, a contest, teaching) and the learner's purpose added, Ember and Luna
 * passed all 47 cases' checks in 3 runs each (19 Dec 2026).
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

  const providerOptions = buildProviderOptions({
    fallbackModels,
    model,
    serviceTier: taskServiceTier("goal-specificity"),
    useFallback,
  });

  const { provenance, result } = await runTaskGeneration({
    analytics,
    generate: () =>
      generateText({
        instructions: systemPrompt,
        model,
        output: Output.object({ schema: goalSpecificitySchema }),
        prompt: userPrompt,
        providerOptions,
        reasoning,
      }),
    systemPrompt,
    task: "goal-specificity",
  });

  return { data: result.output, provenance, systemPrompt, usage: result.usage, userPrompt };
}
