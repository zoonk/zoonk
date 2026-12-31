import "server-only";
import { generateText } from "ai";
import { z } from "zod";
import { zoonkGateway } from "../../gateway";
import { type AiGenerationContext } from "../../provenance/ai-generation-event";
import { runTaskGeneration } from "../../provenance/run-task-generation";
import { buildProviderOptions, taskServiceTier } from "../../provider-options";

/** The model only words one search, so the cheapest that calls a tool does. */
const defaultModel = "openai/gpt-6-luna";
const fallbackModels = ["anthropic/claude-haiku-5.5"] as const;

const MAX_RESULTS = 8;
const MAX_CHARACTERS_PER_RESULT = 3000;

const systemPrompt =
  "You search for what a company says about itself. Search once, then stop. Ask for its products or services, what they do and who they are for.";

const searchOutput = z.object({
  results: z.array(
    z.object({ excerpts: z.array(z.string()), title: z.string().nullish(), url: z.string() }),
  ),
});

export type SearchedBrandPage = { text: string; title: string; url: string };

export type SearchBrandSiteParams = {
  domain: string;
  model?: string;
  useFallback?: boolean;
  analytics?: AiGenerationContext;
};

/**
 * A search index's copy of a company's own pages, for a site that refuses our reader or that only
 * scripts draw. The caller checks each address is on the company's domain.
 */
export async function searchBrandSite({
  analytics,
  domain,
  model = defaultModel,
  useFallback = true,
}: SearchBrandSiteParams) {
  const userPrompt = `COMPANY_SITE: ${domain}`;

  const providerOptions = buildProviderOptions({
    fallbackModels,
    model,
    serviceTier: taskServiceTier("search-brand-site"),
    useFallback,
  });

  const { provenance, result } = await runTaskGeneration({
    analytics,
    generate: () =>
      generateText({
        instructions: systemPrompt,
        model,
        prompt: userPrompt,
        providerOptions,
        reasoning: "none",
        toolChoice: "required",
        tools: {
          web_search: zoonkGateway.tools.parallelSearch({
            excerpts: { maxCharsPerResult: MAX_CHARACTERS_PER_RESULT },
            maxResults: MAX_RESULTS,
            mode: "one-shot",
            sourcePolicy: { includeDomains: [domain] },
          }),
        },
      }),
    libraryInput: true,
    systemPrompt,
    task: "search-brand-site",
  });

  const searches = result.steps.flatMap((step) => step.toolResults);

  if (searches.length === 0) {
    throw new Error("The site search returned no response");
  }

  const pages = searches
    .flatMap((found) => searchOutput.parse(found.output).results)
    .map((page): SearchedBrandPage => ({
      text: page.excerpts.join("\n"),
      title: page.title ?? "",
      url: page.url,
    }));

  return { data: { pages }, provenance, systemPrompt, usage: result.usage, userPrompt };
}
