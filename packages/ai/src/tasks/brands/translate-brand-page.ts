import "server-only";
import { toPlainLine } from "@zoonk/utils/text-repairs";
import { z } from "zod";
import { formatUntrustedInput } from "../../evaluate/untrusted-input";
import { type AiGenerationContext } from "../../provenance/ai-generation-event";
import { type Reasoning, taskServiceTier } from "../../provider-options";
import { draftAgainWhenFlawed } from "../_utils/draft-again";
import { fillPromptLanguages } from "../_utils/prompt-language";
import { runObjectTask } from "../_utils/run-object-task";
import { fillPageWords } from "./company-box-label";
import { countLinesInAnotherScript } from "./page-script";
import promptTemplate from "./translate-brand-page.prompt.md";

/**
 * On 9 pages in 6 languages (28 Dec 2026), courses included, Terra and Sonnet passed every check and read alike side by
 * side, and Terra costs less than half as much.
 */
const defaultModel = "openai/gpt-6.1-terra";
const defaultReasoning: Reasoning = "none";
const fallbackModels = ["anthropic/claude-sonnet-5.6"] as const;

const CLOSING_MARK = /[\s.。…!！]+$/u;

export type BrandPageLine = { kind: "page" | "product" | "topic"; text: string };

const schema = z.object({ lines: z.array(z.object({ number: z.int(), text: z.string() })) });

export type TranslateBrandPageParams = {
  company: string;
  /** The app language to write in. */
  language: string;
  /** In the page's order. */
  lines: readonly BrandPageLine[];
  model?: string;
  reasoning?: Reasoning;
  useFallback?: boolean;
  analytics?: AiGenerationContext;
};

async function draftLines({
  analytics,
  company,
  language,
  lines,
  model = defaultModel,
  reasoning = defaultReasoning,
  useFallback = true,
}: TranslateBrandPageParams) {
  const systemPrompt = fillPageWords({
    language,
    prompt: fillPromptLanguages({
      learnerLanguage: language,
      targetLanguage: undefined,
      template: promptTemplate,
    }),
  });

  const userPrompt = formatUntrustedInput({
    COMPANY: company,
    LINES: lines.map(({ kind, text }, index) => `${index + 1}. [${kind}] ${text}`).join("\n"),
  });

  const { provenance, result } = await runObjectTask({
    analytics,
    fallbackModels,
    libraryInput: true,
    model,
    reasoning,
    schema,
    serviceTier: taskServiceTier("translate-brand-page"),
    systemPrompt,
    task: "translate-brand-page",
    useFallback,
    userPrompt,
  });

  const written = new Map(result.output.lines.map(({ number, text }) => [number, text]));

  return {
    data: {
      lines: lines.map(({ kind }, index) => {
        const text = toPlainLine(written.get(index + 1) ?? "");
        // A topic is a button's name, where a full stop looks like a mistake.
        return kind === "topic" ? text.replace(CLOSING_MARK, "") : text;
      }),
    },
    provenance,
    systemPrompt,
    usage: result.usage,
    userPrompt,
  };
}

/** One text for each line, in the same order. Fails when a line has none, since a page can't miss one. */
export async function translateBrandPage(params: TranslateBrandPageParams) {
  const written = await draftAgainWhenFlawed({
    countProblems: ({ data: { lines } }: Awaited<ReturnType<typeof draftLines>>) =>
      lines.filter((line) => line === "").length +
      countLinesInAnotherScript({ language: params.language, lines }),
    draft: () => draftLines(params),
  });

  if (written.data.lines.includes("")) {
    throw new Error("A line of the page has no translation.");
  }

  return written;
}
