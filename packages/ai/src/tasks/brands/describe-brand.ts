import "server-only";
import { toPlainLine } from "@zoonk/utils/text-repairs";
import { Output, generateText } from "ai";
import { z } from "zod";
import { formatUntrustedInput } from "../../evaluate/untrusted-input";
import { type AiGenerationContext } from "../../provenance/ai-generation-event";
import { runTaskGeneration } from "../../provenance/run-task-generation";
import { type Reasoning, buildProviderOptions, taskServiceTier } from "../../provider-options";
import { failFilteredAnswer, failUnfinishedAnswer } from "../_utils/filtered-answer";
import { getPromptLanguageName } from "../_utils/prompt-language";
import promptTemplate from "./describe-brand.prompt.md";

const defaultModel = "anthropic/claude-haiku-5.5";
const defaultReasoning: Reasoning = "none";
const fallbackModels = ["google/gemini-3.5-flash-lite"] as const;

const schema = z.object({ line: z.string(), name: z.string() });

export type BrandDescription = z.infer<typeof schema>;

export type DescribeBrandParams = {
  domain: string;
  /** The app language the line is written in. */
  language: string;
  /** The website's public pages as text. */
  pages: string;
  model?: string;
  reasoning?: Reasoning;
  useFallback?: boolean;
  analytics?: AiGenerationContext;
};

/** What someone sees right after typing their website: their company's name and what it offers. */
export async function describeBrand({
  analytics,
  domain,
  language,
  model = defaultModel,
  pages,
  reasoning = defaultReasoning,
  useFallback = true,
}: DescribeBrandParams) {
  const systemPrompt = promptTemplate.replaceAll("{{LANGUAGE}}", () =>
    getPromptLanguageName({ language }),
  );

  const userPrompt = formatUntrustedInput({ DOMAIN: domain, PAGES: pages });

  const providerOptions = buildProviderOptions({
    fallbackModels,
    model,
    serviceTier: taskServiceTier("describe-brand"),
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
    task: "describe-brand",
  });

  failFilteredAnswer(result);

  const data: BrandDescription = {
    line: toPlainLine(result.output.line),
    name: toPlainLine(result.output.name),
  };

  return { data, provenance, systemPrompt, usage: result.usage, userPrompt };
}
