import "server-only";
import { toPlainLine } from "@zoonk/utils/text-repairs";
import { z } from "zod";
import { formatUntrustedInput } from "../../evaluate/untrusted-input";
import { type AiGenerationContext } from "../../provenance/ai-generation-event";
import { type Reasoning, taskServiceTier } from "../../provider-options";
import { getPromptLanguageName } from "../_utils/prompt-language";
import { runObjectTask } from "../_utils/run-object-task";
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

  const { provenance, result } = await runObjectTask({
    analytics,
    fallbackModels,
    libraryInput: true,
    model,
    reasoning,
    schema,
    serviceTier: taskServiceTier("describe-brand"),
    systemPrompt,
    task: "describe-brand",
    useFallback,
    userPrompt,
  });

  const data: BrandDescription = {
    line: toPlainLine(result.output.line),
    name: toPlainLine(result.output.name),
  };

  return { data, provenance, systemPrompt, usage: result.usage, userPrompt };
}
