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
import systemPrompt from "./read-job-posting.prompt.md";

/**
 * On 4 jobs and 4 pages that aren't one, in 3 languages (22 Dec 2026), Luna, Haiku 5.5 and Flash
 * Lite told them all apart. Luna's lines were the shortest and cost the least, and nobody waits.
 */
const defaultModel = "openai/gpt-6-luna";
const defaultReasoning: Reasoning = "none";
const fallbackModels = ["anthropic/claude-haiku-5.5"] as const;

const MAX_ASKS = 5;

/* oxlint-disable sort-keys -- Models write fields in this order, and each builds on the ones before. */
function toSchema(languages: readonly string[]) {
  return z.object({
    isOpen: z.boolean(),
    title: z.string(),
    place: z.string(),
    asks: z.array(z.object({ language: z.enum(languages), lines: z.array(z.string()) })),
    requirements: z.array(z.string()),
    applicantsKnow: z.string(),
  });
}
/* oxlint-enable sort-keys */

export type ReadJobPosting = {
  /** In English, what the job expects of whoever applies, or null when anyone could start. */
  applicantsKnow: string | null;
  /** For each language asked for, what matters most for the work first. */
  asks: Record<string, string[]>;
  /** One job people can still apply to. */
  isOpen: boolean;
  /** As the page writes it, or null when it doesn't say. */
  place: string | null;
  title: string | null;
};

export type ReadJobPostingParams = {
  /** Language codes the company's page is in. */
  languages: readonly string[];
  /** The page's own text, a stranger's words. */
  page: string;
  model?: string;
  reasoning?: Reasoning;
  useFallback?: boolean;
  analytics?: AiGenerationContext;
};

const ADDRESS = /https?:|www\.|@/iu;

function squash(text: string): string {
  return text.replaceAll(/\s+/gu, " ").toLowerCase();
}

/** Only words the page shows stand for the job itself, so nothing written about it can name it. */
function copyFrom(page: string, words: string): string | null {
  const line = toPlainLine(words);
  return line && squash(page).includes(squash(line)) ? line : null;
}

function toReading({
  languages,
  page,
  raw,
}: {
  languages: readonly string[];
  page: string;
  raw: z.infer<ReturnType<typeof toSchema>>;
}): ReadJobPosting {
  const title = raw.isOpen ? copyFrom(page, raw.title) : null;

  if (!title) {
    return { applicantsKnow: null, asks: {}, isOpen: false, place: null, title: null };
  }

  const asks = Object.fromEntries(
    languages.map((language) => {
      const read = raw.asks.find((entry) => entry.language === language);
      const lines = read?.lines.map((line) => toPlainLine(line)) ?? [];
      const kept = [...new Set(lines)].filter((line) => line && !ADDRESS.test(line));
      return [language, kept.slice(0, MAX_ASKS)];
    }),
  );

  // With no requirement the page really has, what applicants know was made up.
  const isRequired = raw.requirements.some((line) => copyFrom(page, line) !== null);
  const known = isRequired ? toPlainLine(raw.applicantsKnow) : null;

  return {
    applicantsKnow: known && !ADDRESS.test(known) ? known : null,
    asks,
    isOpen: true,
    place: copyFrom(page, raw.place),
    title,
  };
}

/** What a job posting asks for and expects, in every language its company's page is in, from one reading. */
export async function readJobPosting({
  analytics,
  languages,
  model = defaultModel,
  page,
  reasoning = defaultReasoning,
  useFallback = true,
}: ReadJobPostingParams) {
  const wanted = languages.map(
    (language) => `${language} (${getPromptLanguageName({ language })})`,
  );

  const userPrompt = [`LANGUAGES: ${wanted.join(", ")}`, formatUntrustedInput({ PAGE: page })].join(
    "\n\n",
  );

  const { provenance, result } = await runTaskGeneration({
    analytics,
    generate: () =>
      failUnfinishedAnswer(
        generateText({
          instructions: systemPrompt,
          model,
          output: Output.object({ schema: toSchema(languages) }),
          prompt: userPrompt,
          providerOptions: buildProviderOptions({
            fallbackModels,
            model,
            serviceTier: taskServiceTier("read-job-posting"),
            useFallback,
          }),
          reasoning,
        }),
      ),
    libraryInput: true,
    systemPrompt,
    task: "read-job-posting",
  });

  failFilteredAnswer(result);

  return {
    data: toReading({ languages, page, raw: result.output }),
    provenance,
    systemPrompt,
    usage: result.usage,
    userPrompt,
  };
}
