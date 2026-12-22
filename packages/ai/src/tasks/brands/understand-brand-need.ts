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
import { selectPromptVariants } from "../_utils/prompt-variants";
import promptTemplate from "./understand-brand-need.prompt.md";

/**
 * On 19 requests in 5 languages (22 Dec 2026), Luna without reasoning passed every code check,
 * Haiku 5.5 17 and Flash Lite 16. On 200 reworded needs it counted 8 twice to Haiku's 17.
 */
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
  sameAs: z.string(),
  isPersonal: z.boolean(),
  fileLine: z.string(),
  products: z.array(z.object({ key: z.string(), line: z.string() })),
});
/* oxlint-enable sort-keys */

export type UnderstoodBrandNeed = z.infer<typeof schema>;

/** `line` is null for one of a big catalog that's read by its name alone. */
type BrandNeedProduct = { key: string; line: string | null; name: string };

export type UnderstandBrandNeedParams = {
  company: string;
  /** What the person's file says, read as text; null without one. */
  file: string | null;
  language: string;
  /** Needs others brought to this company, in the shared words the company reads. */
  problems?: readonly { key: string; title: string }[];
  products: readonly BrandNeedProduct[];
  words: string;
  model?: string;
  reasoning?: Reasoning;
  useFallback?: boolean;
  analytics?: AiGenerationContext;
};

function formatProducts(products: readonly BrandNeedProduct[]): string {
  return products
    .map(({ key, line, name }) => `${key}: ${line === null ? name : `${name}. ${line}`}`)
    .join("\n");
}

/** A product or a problem the model made up is dropped, and a need nothing helps with is `beyond`. */
function repair({
  need,
  problems,
  products,
}: {
  need: UnderstoodBrandNeed;
  problems: readonly { key: string }[];
  products: readonly BrandNeedProduct[];
}): UnderstoodBrandNeed {
  const known = new Map(products.map((product) => [product.key, product]));

  const helping = need.products
    .filter(
      ({ key }, index, all) =>
        known.has(key) && all.findIndex((other) => other.key === key) === index,
    )
    .slice(0, MAX_PRODUCTS)
    // One read by its name says nothing of its own here: the caller has the company's words for it.
    .map(({ key, line }) => ({
      isNamed: known.get(key)?.line === null,
      key,
      line: known.get(key)?.line === null ? "" : toPlainLine(line),
    }))
    .flatMap(({ isNamed, key, line }) => (isNamed || line !== "" ? [{ key, line }] : []));

  const title = toPlainLine(need.title);
  const asks = need.outcome === "helps" || need.outcome === "beyond";
  const described = asks && title === "" ? "unclear" : need.outcome;
  const outcome = described === "helps" && helping.length === 0 ? "beyond" : described;

  return {
    fileLine: toPlainLine(need.fileLine),
    isPersonal: need.isPersonal,
    outcome,
    products: outcome === "helps" ? helping : [],
    sameAs: asks && problems.some(({ key }) => key === need.sameAs) ? need.sameAs : "",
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
  problems = [],
  products,
  reasoning = defaultReasoning,
  useFallback = true,
  words,
}: UnderstandBrandNeedParams) {
  const systemPrompt = fillPromptLanguages({
    learnerLanguage: language,
    targetLanguage: undefined,
    template: selectPromptVariants({
      template: promptTemplate,
      variants: {
        namedProducts: products.some((product) => product.line === null),
        problems: problems.length > 0,
      },
    }),
  });

  const userPrompt = formatUntrustedInput({
    COMPANY: company,
    PRODUCTS: formatProducts(products),
    ...(problems.length > 0 && {
      PROBLEMS: problems.map(({ key, title }) => `${key}: ${title}`).join("\n"),
    }),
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
    data: repair({ need: result.output, problems, products }),
    provenance,
    systemPrompt,
    usage: result.usage,
    userPrompt,
  };
}
