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
import { BRAND_PRODUCT_RULE } from "./brand-product-rule";
import promptTemplate from "./find-on-brand-site.prompt.md";

const defaultModel = "openai/gpt-6-luna";
const defaultReasoning: Reasoning = "none";
const fallbackModels = ["anthropic/claude-haiku-5.5"] as const;

/* oxlint-disable sort-keys -- Models write fields in this order, and each builds on the ones before. */
function buildSchema(languages: readonly string[]) {
  const lines = Object.fromEntries(languages.map((language) => [language, z.string()]));

  const product = z.object({
    name: z.string(),
    quote: z.string(),
    lines: z.object(lines),
    customersKnow: z.string(),
  });

  return z.object({ products: z.array(product) });
}
/* oxlint-enable sort-keys */

export type BrandSiteFindings = z.infer<ReturnType<typeof buildSchema>>;

export type FindOnBrandSiteParams = {
  domain: string;
  /** The products the company's page has already. */
  known: readonly { line: string; name: string }[];
  /** The app languages the page is written in. */
  languages: readonly string[];
  /** The website's public pages as text. */
  pages: string;
  model?: string;
  reasoning?: Reasoning;
  useFallback?: boolean;
  analytics?: AiGenerationContext;
};

/** The products another website of a company's adds to its page. Each is a claim until core finds it on the site. */
export async function findOnBrandSite({
  analytics,
  domain,
  known,
  languages,
  model = defaultModel,
  pages,
  reasoning = defaultReasoning,
  useFallback = true,
}: FindOnBrandSiteParams) {
  const names = languages.map((language) => `${language} (${getPromptLanguageName({ language })})`);

  const systemPrompt = promptTemplate
    .replaceAll("{{LANGUAGES}}", () => names.join(", "))
    .replaceAll("{{PRODUCT_RULE}}", () => BRAND_PRODUCT_RULE);

  const userPrompt = formatUntrustedInput({
    DOMAIN: domain,
    KNOWN: known.map(({ line, name }) => `- ${name}: ${line}`).join("\n") || "Nothing yet.",
    PAGES: pages,
  });

  const providerOptions = buildProviderOptions({
    fallbackModels,
    model,
    serviceTier: taskServiceTier("find-on-brand-site"),
    useFallback,
  });

  const { provenance, result } = await runTaskGeneration({
    analytics,
    generate: () =>
      failUnfinishedAnswer(
        generateText({
          instructions: systemPrompt,
          model,
          output: Output.object({ schema: buildSchema(languages) }),
          prompt: userPrompt,
          providerOptions,
          reasoning,
        }),
      ),
    libraryInput: true,
    systemPrompt,
    task: "find-on-brand-site",
  });

  failFilteredAnswer(result);

  const data: BrandSiteFindings = {
    products: result.output.products.map(({ customersKnow, lines, name, quote }) => ({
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
