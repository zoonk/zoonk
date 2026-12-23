import "server-only";
import { toPlainLine } from "@zoonk/utils/text-repairs";
import { Output, generateText } from "ai";
import { z } from "zod";
import { formatUntrustedInput } from "../../evaluate/untrusted-input";
import { type AiGenerationContext } from "../../provenance/ai-generation-event";
import { runTaskGeneration } from "../../provenance/run-task-generation";
import { type Reasoning, buildProviderOptions, taskServiceTier } from "../../provider-options";
import { draftAgainWhenFlawed } from "../_utils/draft-again";
import { failFilteredAnswer, failUnfinishedAnswer } from "../_utils/filtered-answer";
import { fillPromptLanguages, getPromptLanguageName } from "../_utils/prompt-language";
import { fillBoxLabel } from "./company-box-label";
import { countLinesInAnotherScript } from "./page-script";
import promptTemplate from "./write-brand-page.prompt.md";

/**
 * Chosen by reading the pages it wrote for real sites (22 Dec 2026), before the eval had runs: on the
 * same 6 sites, Luna without reasoning wrote a page in 3.6 s at the median for under $0.001. At its
 * default reasoning it took 14 s for no better a page, Haiku 5.5 took 14.7 s, and Flash Lite, at
 * 2 s, copied the sites' praise and made lessons of contacting support.
 */
const defaultModel = "openai/gpt-6-luna";
const defaultReasoning: Reasoning = "none";
const fallbackModels = ["anthropic/claude-haiku-5.5"] as const;

/* oxlint-disable sort-keys -- Models write fields in this order, and each builds on the ones before. */
const schema = z.object({
  name: z.string(),
  question: z.string(),
  problems: z.array(z.string()),
  example: z.string(),
  customersKnow: z.string(),
  products: z.array(
    z.object({
      name: z.string(),
      line: z.string(),
      uses: z.array(z.string()),
      quote: z.string(),
      customersKnow: z.string(),
    }),
  ),
  lessons: z.array(z.string()),
});
/* oxlint-enable sort-keys */

/** The screen puts an ellipsis after the example, and a problem is a title. */
const CLOSING_MARK = /[\s.。…!！]+$/u;

export type BrandPageWords = z.infer<typeof schema>;

export type WriteBrandPageParams = {
  domain: string;
  /** The app language the page is written in. */
  language: string;
  /** The site's public pages as text, the only source about the company. */
  pages: string;
  model?: string;
  reasoning?: Reasoning;
  useFallback?: boolean;
  analytics?: AiGenerationContext;
};

function toLines(lines: readonly string[]): string[] {
  return [...new Set(lines.map((line) => toPlainLine(line)).filter(Boolean))];
}

function repair(words: BrandPageWords): BrandPageWords {
  return {
    customersKnow: toPlainLine(words.customersKnow),
    example: toPlainLine(words.example).replace(CLOSING_MARK, ""),
    lessons: toLines(words.lessons),
    name: toPlainLine(words.name),
    problems: toLines(words.problems.map((line) => line.replace(CLOSING_MARK, ""))),
    products: words.products.map((product) => ({
      customersKnow: toPlainLine(product.customersKnow),
      line: toPlainLine(product.line),
      name: toPlainLine(product.name),
      quote: product.quote,
      uses: toLines(product.uses),
    })),
    question: toPlainLine(words.question),
  };
}

async function draftPage({
  analytics,
  domain,
  language,
  model = defaultModel,
  pages,
  reasoning = defaultReasoning,
  useFallback = true,
}: WriteBrandPageParams) {
  const systemPrompt = fillBoxLabel({
    language,
    prompt: fillPromptLanguages({
      learnerLanguage: language,
      targetLanguage: language,
      template: promptTemplate,
    }),
  });

  /** Last, after the pages: a site in Japanese otherwise got its Korean and Turkish pages in Japanese. */
  const userPrompt = [
    formatUntrustedInput({ DOMAIN: domain, PAGES: pages }),
    `Write the page in ${getPromptLanguageName({ language })}.`,
  ].join("\n\n");

  const providerOptions = buildProviderOptions({
    fallbackModels,
    model,
    serviceTier: taskServiceTier("write-brand-page"),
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
    task: "write-brand-page",
  });

  failFilteredAnswer(result);

  return { data: repair(result.output), provenance, systemPrompt, usage: result.usage, userPrompt };
}

/** Every product is a claim until core finds it on the site (`keepBrandPageClaims`). */
export function writeBrandPage(params: WriteBrandPageParams) {
  return draftAgainWhenFlawed({
    countProblems: ({ data: { example, lessons, problems, question } }) =>
      countLinesInAnotherScript({
        language: params.language,
        lines: [question, example, ...problems, ...lessons],
      }),
    draft: () => draftPage(params),
  });
}
