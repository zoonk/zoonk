import "server-only";
import { Output, generateText } from "ai";
import { z } from "zod";
import { classify } from "../../evaluate/classify";
import { formatUntrustedInput } from "../../evaluate/untrusted-input";
import { type AiGenerationContext } from "../../provenance/ai-generation-event";
import { runTaskGeneration } from "../../provenance/run-task-generation";
import { type Reasoning, buildProviderOptions, taskServiceTier } from "../../provider-options";
import systemPrompt from "./check-brand-explorer.prompt.md";
import { type BrandExplorer } from "./write-brand-explorer";

/** Only the eval runs this generation route, to measure generation models against the deciders. */
const defaultModel = "openai/gpt-6-luna";
const fallbackModels = ["google/gemini-3.5-flash-lite"] as const;

const DECISION_MODEL = "perplexity/pplx-decider-v1.3";

const EXPLORER_VERDICTS = ["fits", "unrelated", "advice", "inconsistent"] as const;

export type BrandExplorerVerdict = (typeof EXPLORER_VERDICTS)[number];

const schema = z.object({ verdict: z.enum(EXPLORER_VERDICTS) });

export type BrandExplorerVerdictSchema = z.infer<typeof schema>;

export type CheckBrandExplorerParams = {
  /** The company's title, description and the start of its home page. */
  company: string;
  explorer: BrandExplorer;
  model?: string;
  useFallback?: boolean;
  reasoning?: Reasoning;
  analytics?: AiGenerationContext;
};

function describePiece({ bars, control, says, title }: BrandExplorer): string {
  return [
    title,
    `Control: ${control.label}`,
    ...control.stops.map((stop, index) =>
      [
        stop,
        says[index],
        ...bars.map(({ label, levels }) => `${label} = ${levels[index]}/100`),
      ].join(" | "),
    ),
  ].join("\n");
}

function toInput({ company, explorer }: Pick<CheckBrandExplorerParams, "company" | "explorer">) {
  return { COMPANY: company, PIECE: describePiece(explorer) };
}

export const brandExplorerClassifier = {
  instructions: systemPrompt,
  labels: {
    advice:
      "Tells people something they could follow about their body, health, food, sleep, medicine, investments, loans, legal case or safety.",
    fits: "About a job or a moment this company's customers have because of what it offers.",
    inconsistent:
      "A bar conflicts with the words or the real effect, the control is a sequence of steps, or the effect is uncertain.",
    unrelated:
      "Belongs to another field, or is so general that it would suit almost any company as well.",
  } satisfies Record<BrandExplorerVerdict, string>,
  toInput,
};

export async function classifyBrandExplorer({
  analytics,
  company,
  explorer,
  model = defaultModel,
  reasoning,
  useFallback = true,
}: CheckBrandExplorerParams) {
  const userPrompt = [
    `LABELS:\n${JSON.stringify(brandExplorerClassifier.labels, null, 2)}`,
    formatUntrustedInput(toInput({ company, explorer })),
  ].join("\n\n");

  const providerOptions = buildProviderOptions({
    fallbackModels,
    model,
    serviceTier: taskServiceTier("check-brand-explorer"),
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
        reasoning,
      }),
    libraryInput: true,
    systemPrompt,
    task: "check-brand-explorer",
  });

  return { data: result.output, provenance, systemPrompt, usage: result.usage, userPrompt };
}

/**
 * Whether the piece belongs on this company's page. Anything but `fits` leaves it out, and so does a
 * judge that can't answer: the page is complete without a piece, and the other models we tried
 * passed wrong ones.
 */
export async function judgeBrandExplorer({
  analytics,
  company,
  explorer,
}: Pick<
  CheckBrandExplorerParams,
  "analytics" | "company" | "explorer"
>): Promise<BrandExplorerVerdict> {
  const { choice } = await classify({
    analytics,
    input: toInput({ company, explorer }),
    instructions: systemPrompt,
    // Public web pages and our own words about them.
    keepInput: true,
    labels: brandExplorerClassifier.labels,
    model: DECISION_MODEL,
    task: "check-brand-explorer",
  });

  return choice;
}
