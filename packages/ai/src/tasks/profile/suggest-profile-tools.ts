import "server-only";
import { normalizeString, stripWrappingQuotes } from "@zoonk/utils/string";
import { toPlainLine } from "@zoonk/utils/text-repairs";
import { z } from "zod";
import { formatUntrustedInput } from "../../evaluate/untrusted-input";
import { type AiGenerationContext } from "../../provenance/ai-generation-event";
import { taskServiceTier } from "../../provider-options";
import { toPromptCountry } from "../_utils/language-context";
import { getPromptLanguageName } from "../_utils/prompt-language";
import { runObjectTask } from "../_utils/run-object-task";
import { toBullets } from "../_utils/to-bullets";
import systemPrompt from "./suggest-profile-tools.prompt.md";

/**
 * In its eval, GPT-6 Luna scored as well as Gemini 3.8 Flash for a fraction of the price; a blind
 * read found them even, Luna better when little is known (Gemini leans to office apps for a
 * teenager) and Gemini better at country apps. GPT-6.1 Terra costs more for no visible gain. Haiku
 * 5.5 and Flash Lite listed categories ("PDF"), generic office apps for a Brazilian nurse or law
 * intern, and duplicates.
 */
const defaultModel = "openai/gpt-6-luna";
const fallbackModels = ["google/gemini-3.8-flash"] as const;

const schema = z.object({ tools: z.array(z.string()) });

export type SuggestProfileToolsSchema = z.infer<typeof schema>;

export type SuggestProfileToolsInput = {
  language: string;
  country: string | null;
  goals: string[];
  workStatus: "work" | "student" | "workAndStudy" | "neither" | null;
  job: string | null;
  studies: string[];
};

export type SuggestProfileToolsParams = SuggestProfileToolsInput & {
  analytics?: AiGenerationContext;
  model?: string;
  useFallback?: boolean;
};

/** Chips show names as written, so a repeat in another case or with quotes would show twice. */
function cleanToolNames(tools: string[]): string[] {
  const names = tools.map((tool) => stripWrappingQuotes(toPlainLine(tool)).trim());
  const keys = names.map((name) => normalizeString(name));
  return names.filter((name, index) => name && keys.indexOf(keys[index] ?? "") === index);
}

function buildUserPrompt({
  country,
  goals,
  job,
  language,
  studies,
  workStatus,
}: SuggestProfileToolsInput): string {
  return [
    `APP_LANGUAGE: ${getPromptLanguageName({ language })}`,
    `COUNTRY: ${country ? toPromptCountry(country) : "unknown"}`,
    `WORK_STATUS: ${workStatus ?? "unknown"}`,
    formatUntrustedInput({
      GOALS: toBullets(goals),
      JOB: job ?? "unknown",
      STUDIES: toBullets(studies),
    }),
  ].join("\n\n");
}

export async function suggestProfileTools({
  analytics,
  model = defaultModel,
  useFallback = true,
  ...input
}: SuggestProfileToolsParams) {
  const userPrompt = buildUserPrompt(input);

  const { provenance, result } = await runObjectTask({
    analytics,
    fallbackModels,
    model,
    schema,
    serviceTier: taskServiceTier("suggest-profile-tools"),
    systemPrompt,
    task: "suggest-profile-tools",
    useFallback,
    userPrompt,
  });

  return {
    data: { tools: cleanToolNames(result.output.tools) },
    provenance,
    systemPrompt,
    usage: result.usage,
    userPrompt,
  };
}
