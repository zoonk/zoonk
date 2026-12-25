import "server-only";
import { toPlainLine } from "@zoonk/utils/text-repairs";
import { z } from "zod";
import { formatUntrustedInput } from "../../evaluate/untrusted-input";
import { type AiGenerationContext } from "../../provenance/ai-generation-event";
import { type Reasoning, taskServiceTier } from "../../provider-options";
import { getPromptLanguageName } from "../_utils/prompt-language";
import { selectPromptVariants } from "../_utils/prompt-variants";
import { runObjectTask } from "../_utils/run-object-task";
import { BRAND_PRODUCT_RULE } from "./brand-product-rule";
import promptTemplate from "./find-on-brand-site.prompt.md";

/**
 * Chosen on 12 real websites, three runs each (23 Dec 2026): Terra and Sonnet named the right kind of
 * thing every time, Terra in 3 s for 1.5 cents and Sonnet in 9 s for 3. Luna, at a tenth of the cost,
 * listed one product's parts or a shop's own name on some runs, and with reasoning took 17 s or more.
 * Haiku listed features as products.
 */
const defaultModel = "openai/gpt-6.1-terra";
const defaultReasoning: Reasoning = "none";
const fallbackModels = ["anthropic/claude-sonnet-5.6"] as const;

/** What the prompt asks for at most. Each product gets courses of its own, which cost far more. */
const MAX_PRODUCTS = 6;

/* oxlint-disable sort-keys -- Models write fields in this order, and each builds on the ones before. */
function buildSchema({ isFirst, languages }: { isFirst: boolean; languages: readonly string[] }) {
  const lines = Object.fromEntries(languages.map((language) => [language, z.string()]));

  const product = z.object({
    name: z.string(),
    quote: z.string(),
    lines: z.object(lines),
    customersKnow: z.string(),
  });

  const found = { customersGet: z.string(), products: z.array(product) };
  return isFirst ? z.object({ company: z.string(), ...found }) : z.object(found);
}
/* oxlint-enable sort-keys */

type Found = z.infer<ReturnType<typeof buildSchema>>;

export type BrandSiteFindings = Pick<Found, "customersGet" | "products"> & {
  /** The company's own name. Null for another website of a company that has a page. */
  company: string | null;
};

export type FindOnBrandSiteParams = {
  domain: string;
  /** The company has no page yet, so its website names it too. */
  isFirst?: boolean;
  /** The products the company's page has already. */
  known: readonly { line: string; name: string }[];
  /** The app languages the page is written in. */
  languages: readonly string[];
  pages: string;
  model?: string;
  reasoning?: Reasoning;
  useFallback?: boolean;
  analytics?: AiGenerationContext;
};

/** The products a website of a company's adds to its page, the first one included. Each is a claim until core finds it on the site. */
export async function findOnBrandSite({
  analytics,
  domain,
  isFirst = false,
  known,
  languages,
  model = defaultModel,
  pages,
  reasoning = defaultReasoning,
  useFallback = true,
}: FindOnBrandSiteParams) {
  const names = languages.map((language) => `${language} (${getPromptLanguageName({ language })})`);

  const systemPrompt = selectPromptVariants({
    template: promptTemplate,
    variants: { first: isFirst },
  })
    .replaceAll("{{LANGUAGES}}", () => names.join(", "))
    .replaceAll("{{PRODUCT_RULE}}", () => BRAND_PRODUCT_RULE);

  const userPrompt = formatUntrustedInput({
    DOMAIN: domain,
    KNOWN: known.map(({ line, name }) => `- ${name}: ${line}`).join("\n") || "Nothing yet.",
    PAGES: pages,
  });

  const { provenance, result } = await runObjectTask({
    analytics,
    fallbackModels,
    libraryInput: true,
    model,
    reasoning,
    schema: buildSchema({ isFirst, languages }),
    serviceTier: taskServiceTier("find-on-brand-site"),
    systemPrompt,
    task: "find-on-brand-site",
    useFallback,
    userPrompt,
  });

  const { output } = result;
  const company = "company" in output ? output.company : null;

  const data: BrandSiteFindings = {
    company: typeof company === "string" ? toPlainLine(company) : null,
    customersGet: toPlainLine(output.customersGet),
    products: output.products
      .slice(0, MAX_PRODUCTS)
      .map(({ customersKnow, lines, name, quote }) => ({
        customersKnow: toPlainLine(customersKnow),
        lines: Object.fromEntries(
          Object.entries(lines).map(([language, line]) => [language, toPlainLine(line)]),
        ),
        name: toPlainLine(name),
        quote,
      })),
  };

  return { data, provenance, systemPrompt, usage: result.usage, userPrompt };
}
