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
import promptTemplate from "./understand-brand-need.prompt.md";

const defaultModel = "openai/gpt-6-luna";
const defaultReasoning: Reasoning = "none";
const fallbackModels = ["anthropic/claude-haiku-5.5"] as const;

const MAX_PRODUCTS = 3;
const MAX_SEARCH_TERMS = 6;

/* oxlint-disable sort-keys -- Models write fields in this order, and each builds on the ones before. */
const schema = z.object({
  outcome: z.enum(["helps", "beyond", "unclear", "unsafe"]),
  title: z.string(),
  summary: z.string(),
  searchTerms: z.array(z.string()),
  isPersonal: z.boolean(),
  fileLine: z.string(),
  products: z.array(z.object({ key: z.string(), line: z.string() })),
});
/* oxlint-enable sort-keys */

export type UnderstoodBrandNeed = z.infer<typeof schema>;

type BrandNeedProduct = { key: string; line: string; name: string };

export type UnderstandBrandNeedParams = {
  company: string;
  /** What the person's file says, read as text; null without one. */
  file: string | null;
  language: string;
  products: readonly BrandNeedProduct[];
  words: string;
  model?: string;
  reasoning?: Reasoning;
  useFallback?: boolean;
  analytics?: AiGenerationContext;
};

function formatProducts(products: readonly BrandNeedProduct[]): string {
  return products.map(({ key, line, name }) => `${key}: ${name}. ${line}`).join("\n");
}

/** A product the model made up is dropped, and a need nothing helps with is `beyond`. */
function repair({
  need,
  products,
}: {
  need: UnderstoodBrandNeed;
  products: readonly BrandNeedProduct[];
}): UnderstoodBrandNeed {
  const known = new Set(products.map((product) => product.key));

  const helping = need.products
    .filter(
      ({ key }, index, all) =>
        known.has(key) && all.findIndex((other) => other.key === key) === index,
    )
    .slice(0, MAX_PRODUCTS)
    .map(({ key, line }) => ({ key, line: toPlainLine(line) }))
    .filter(({ line }) => line !== "");

  const title = toPlainLine(need.title);
  const asks = need.outcome === "helps" || need.outcome === "beyond";
  const described = asks && title === "" ? "unclear" : need.outcome;
  const outcome = described === "helps" && helping.length === 0 ? "beyond" : described;

  return {
    fileLine: toPlainLine(need.fileLine),
    isPersonal: need.isPersonal,
    outcome,
    products: outcome === "helps" ? helping : [],
    searchTerms: need.searchTerms
      .map((term) => toPlainLine(term))
      .filter(Boolean)
      .slice(0, MAX_SEARCH_TERMS),
    summary: toPlainLine(need.summary),
    title,
  };
}

/** Reads one person's words and file, so its call is always personal. */
export async function understandBrandNeed({
  analytics,
  company,
  file,
  language,
  model = defaultModel,
  products,
  reasoning = defaultReasoning,
  useFallback = true,
  words,
}: UnderstandBrandNeedParams) {
  const systemPrompt = fillPromptLanguages({
    learnerLanguage: language,
    targetLanguage: undefined,
    template: promptTemplate,
  });

  const userPrompt = formatUntrustedInput({
    COMPANY: company,
    PRODUCTS: formatProducts(products),
    ...(file && { FILE: file }),
    WORDS: words,
  });

  const providerOptions = buildProviderOptions({
    fallbackModels,
    model,
    serviceTier: taskServiceTier("understand-brand-need"),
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
    systemPrompt,
    task: "understand-brand-need",
  });

  failFilteredAnswer(result);

  return {
    data: repair({ need: result.output, products }),
    provenance,
    systemPrompt,
    usage: result.usage,
    userPrompt,
  };
}
