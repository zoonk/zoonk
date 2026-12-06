import "server-only";
import { Output, generateText } from "ai";
import { z } from "zod";
import { formatUntrustedInput } from "../../evaluate/untrusted-input";
import { type AiGenerationContext } from "../../provenance/ai-generation-event";
import { runTaskGeneration } from "../../provenance/run-task-generation";
import { buildProviderOptions, chooseServiceTier } from "../../provider-options";
import systemPrompt from "./practitioner-audience.prompt.md";

/**
 * On 18 cases × 3 runs (6 Dec 2026), Haiku 5.5, Luna and Flash Lite were all right on 54 of 54;
 * Haiku costs least ($0.07 per 1k runs vs Luna's $0.21 and Flash Lite's $0.49, p50 1.2s).
 */
const defaultModel = "anthropic/claude-haiku-5.5";
const fallbackModels = ["openai/gpt-6-luna"] as const;

/** More than a learner's background ever holds; the rest would only dilute the job and studies. */
const MAX_BACKGROUND_STATEMENTS = 12;

const schema = z.object({ practitioner: z.boolean() });

export type PractitionerAudienceResult = z.infer<typeof schema>;

type PractitionerAudienceInput = {
  /** Other things the learner said about themselves, in their language. */
  background: string[];
  goal: string;
  job: string | null;
  /** One line per field, as `field` or `field: subject`. */
  studies: string[];
  workStatus: "neither" | "student" | "work" | "workAndStudy" | null;
};

export type PractitionerAudienceParams = PractitionerAudienceInput & {
  analytics?: AiGenerationContext;
  model?: string;
  useFallback?: boolean;
};

function buildUserPrompt({
  background,
  goal,
  job,
  studies,
  workStatus,
}: PractitionerAudienceInput): string {
  return formatUntrustedInput({
    BACKGROUND: background.slice(0, MAX_BACKGROUND_STATEMENTS).join("\n"),
    GOAL: goal,
    JOB: job ?? "",
    STUDIES: studies.join("\n"),
    WORK_STATUS: workStatus ?? "unknown",
  });
}

/** Whether a learn goal's lessons should be written for practitioners of its field. */
export async function judgePractitionerAudience({
  analytics,
  model = defaultModel,
  useFallback = true,
  ...input
}: PractitionerAudienceParams) {
  const userPrompt = buildUserPrompt(input);

  const providerOptions = buildProviderOptions({
    fallbackModels,
    model,
    serviceTier: chooseServiceTier({ wait: "learner" }),
    useFallback,
  });

  const { provenance, result } = await runTaskGeneration({
    analytics,
    generate: () =>
      generateText({
        instructions: systemPrompt,
        model,
        output: Output.object({ schema }),
        prompt: userPrompt,
        providerOptions,
      }),
    systemPrompt,
    task: "practitioner-audience",
  });

  const data: PractitionerAudienceResult = result.output;

  return { data, provenance, systemPrompt, usage: result.usage, userPrompt };
}
