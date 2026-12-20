import "server-only";
import { Output, generateText } from "ai";
import { z } from "zod";
import { classify } from "../../evaluate/classify";
import { formatUntrustedInput } from "../../evaluate/untrusted-input";
import { type AiGenerationContext } from "../../provenance/ai-generation-event";
import { runTaskGeneration } from "../../provenance/run-task-generation";
import { type Reasoning, buildProviderOptions, taskServiceTier } from "../../provider-options";
import systemPrompt from "./brand-page-kind.prompt.md";

/**
 * Only the eval runs this generation route, to measure generation models against the decider that
 * production asks (`DECISION_MODEL` below).
 */
const defaultModel = "openai/gpt-6-luna";
const fallbackModels = ["google/gemini-3.5-flash-lite"] as const;

/**
 * On 28 cases × 3 runs in English, Portuguese and Japanese (19 Dec 2026), Decider V1.3 got all 84
 * labels right at $0.0191 per 1k and 0.31 s at the median; Jev 1.16.0 got 81, missing three of the
 * brand's own pages but never calling a user's, partner's, customer's or mixed page the brand's own.
 */
const DECISION_MODEL = "perplexity/pplx-decider-v1.3";
const FALLBACK_DECISION_MODEL = "typesafe-ai/jev-1.16.0";

const BRAND_PAGE_KINDS = ["ownProducts", "makesThisProduct", "other"] as const;

export type BrandPageKind = (typeof BRAND_PAGE_KINDS)[number];

const schema = z.object({ kind: z.enum(BRAND_PAGE_KINDS) });

export type BrandPageKindSchema = z.infer<typeof schema>;

/** What a page's owner writes to say what it is; the app never sends a page's entries or posts. */
export type JudgedPage = { description: string; title: string; topHeading: string; url: string };

/** The brand's registrable domain and its fetched homepage, never a model's word. */
export type JudgedBrand = { domain: string; title: string; topHeading: string };

export type BrandPageKindParams = {
  brand: JudgedBrand;
  page: JudgedPage;
  product: string;
  model?: string;
  useFallback?: boolean;
  reasoning?: Reasoning;
  analytics?: AiGenerationContext;
};

function toInput({
  brand,
  page,
  product,
}: Pick<BrandPageKindParams, "brand" | "page" | "product">) {
  return {
    BRAND_HOME: [brand.title, brand.topHeading].filter(Boolean).join(" | ") || "(unknown)",
    BRAND_SITE: brand.domain,
    DESCRIPTION: page.description || "(none)",
    HEADING: page.topHeading || "(none)",
    PRODUCT: product,
    TITLE: page.title || "(none)",
    URL: page.url,
  };
}

export const brandPageKindClassifier = {
  instructions: systemPrompt,
  labels: {
    makesThisProduct:
      "The brand's own page about the named product as one it makes: product page, docs, release notes, manual.",
    other:
      "Partners, customers, marketplaces, mixed or another company's catalogs, user-written pages, anything else.",
    ownProducts: "A list of products this brand itself makes.",
  } satisfies Record<BrandPageKind, string>,
  toInput,
};

export async function classifyBrandPageKind({
  analytics,
  brand,
  model = defaultModel,
  page,
  product,
  reasoning,
  useFallback = true,
}: BrandPageKindParams) {
  const userPrompt = formatUntrustedInput(toInput({ brand, page, product }));

  const providerOptions = buildProviderOptions({
    fallbackModels,
    model,
    serviceTier: taskServiceTier("brand-page-kind"),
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
    task: "brand-page-kind",
  });

  return { data: result.output, provenance, systemPrompt, usage: result.usage, userPrompt };
}

/**
 * Whether a page is the brand's own list of its products, its own page about the product, or
 * neither. It reads only what the page says it is, and the brand it's judged for comes from pages
 * the server fetched.
 */
export async function judgeBrandPage({
  analytics,
  brand,
  page,
  product,
}: Pick<BrandPageKindParams, "analytics" | "brand" | "page" | "product">): Promise<BrandPageKind> {
  const result = await classify({
    analytics,
    fallbackModel: FALLBACK_DECISION_MODEL,
    input: toInput({ brand, page, product }),
    instructions: systemPrompt,
    // A public page's own title and description, stored with the page anyway.
    keepInput: true,
    labels: brandPageKindClassifier.labels,
    model: DECISION_MODEL,
    task: "brand-page-kind",
  });

  return result.choice;
}
