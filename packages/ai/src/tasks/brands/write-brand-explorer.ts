import "server-only";
import { toPlainLine } from "@zoonk/utils/text-repairs";
import { Output, generateText } from "ai";
import { z } from "zod";
import { formatUntrustedInput } from "../../evaluate/untrusted-input";
import { type AiGenerationContext } from "../../provenance/ai-generation-event";
import { runTaskGeneration } from "../../provenance/run-task-generation";
import { type Reasoning, buildProviderOptions, taskServiceTier } from "../../provider-options";
import { failFilteredAnswer, failUnfinishedAnswer } from "../_utils/filtered-answer";
import { fillPromptLanguages } from "../_utils/prompt-language";
import promptTemplate from "./write-brand-explorer.prompt.md";

/** Two runs on each of seven sites: all 14 pieces passed the drawing checks, including the thin bakery. */
const defaultModel = "anthropic/claude-sonnet-5.6";
const defaultReasoning: Reasoning = "none";
const fallbackModels = ["openai/gpt-6.1-terra"] as const;

/* oxlint-disable sort-keys -- Models write fields in this order, and each builds on the ones before. */
const schema = z.object({
  // Thinking on paper: without it, a model that skips reasoning reaches for any idea it knows.
  customer: z.string(),
  ideas: z.array(z.string()),
  title: z.string(),
  control: z.object({ label: z.string(), stops: z.array(z.string()) }),
  subject: z.string(),
  says: z.array(z.string()),
  bars: z.array(z.object({ label: z.string(), levels: z.array(z.number()) })),
  start: z.int(),
});
/* oxlint-enable sort-keys */

/** Levels and words only: core draws them, so no formula, position or figure comes from a model. */
export const brandExplorerSchema = schema.omit({ customer: true, ideas: true });
export type BrandExplorer = z.infer<typeof brandExplorerSchema>;

export type WriteBrandExplorerParams = {
  domain: string;
  /** The app language the page is written in. */
  language: string;
  pages: string;
  model?: string;
  reasoning?: Reasoning;
  useFallback?: boolean;
  analytics?: AiGenerationContext;
};

function repair({ bars, control, says, start, subject, title }: BrandExplorer): BrandExplorer {
  return {
    bars: bars.map((bar) => ({ label: toPlainLine(bar.label), levels: bar.levels })),
    control: {
      label: toPlainLine(control.label),
      stops: control.stops.map((stop) => toPlainLine(stop)),
    },
    says: says.map((line) => toPlainLine(line)),
    start,
    subject: toPlainLine(subject),
    title: toPlainLine(title),
  };
}

export async function writeBrandExplorer({
  analytics,
  domain,
  language,
  model = defaultModel,
  pages,
  reasoning = defaultReasoning,
  useFallback = true,
}: WriteBrandExplorerParams) {
  const systemPrompt = fillPromptLanguages({
    learnerLanguage: language,
    targetLanguage: language,
    template: promptTemplate,
  });

  const userPrompt = formatUntrustedInput({ DOMAIN: domain, PAGES: pages });

  const providerOptions = buildProviderOptions({
    fallbackModels,
    model,
    serviceTier: taskServiceTier("write-brand-explorer"),
    useFallback,
  });

  const { provenance, result } = await runTaskGeneration({
    analytics,
    generate: () =>
      failUnfinishedAnswer(
        generateText({
          instructions: systemPrompt,
          model,
          output: Output.object({ schema }),
          prompt: userPrompt,
          providerOptions,
          reasoning,
        }),
      ),
    libraryInput: true,
    systemPrompt,
    task: "write-brand-explorer",
  });

  failFilteredAnswer(result);

  return { data: repair(result.output), provenance, systemPrompt, usage: result.usage, userPrompt };
}
