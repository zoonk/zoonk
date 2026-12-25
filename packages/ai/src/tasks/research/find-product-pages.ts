import "server-only";
import { toIsoDay } from "@zoonk/utils/calendar-day";
import { z } from "zod";
import { type AiGenerationContext } from "../../provenance/ai-generation-event";
import { type Reasoning, type ServiceTier } from "../../provider-options";
import { selectPromptVariants } from "../_utils/prompt-variants";
import promptTemplate from "./find-product-pages.prompt.md";
import { type ResearchSearchTool } from "./research-search-tools";
import { runSearchTask } from "./run-search-task";
import { type ProductHints } from "./source-research-plan";

/**
 * With Parallel on 12 cases (8 Nov 2026), Flash scored 10.00 at $17.43/1k and Haiku 5.5 9.87 at
 * $11.22/1k. Read blind, Haiku gave iPhone's iOS update notes as its model list and TOTVS's generic
 * systems page as Protheus's: these pages feed a product many learners share, so the saving isn't
 * worth it. Haiku is the fallback. Gemini 4 Hydrogen scored 10.00 to Flash's 9.89 (18 Nov 2026) at
 * $82.64/1k against $20.68/1k, with an 80 s p95 against 22 s.
 */
const defaultModel = "google/gemini-3.8-flash";
const fallbackModels = ["anthropic/claude-haiku-5.5"] as const;
const defaultSearchTool: ResearchSearchTool = "parallel";
const MAX_MAKER_URLS = 3;

const schema = z.object({
  brandUrl: z.string().nullable(),
  docsUrl: z.string().nullable(),
  makerUrls: z.array(z.string()),
  productUrl: z.string().nullable(),
  releaseUrl: z.string().nullable(),
  releasesUrl: z.string().nullable(),
});

export type ProductPages = z.infer<typeof schema>;

/** A known product's call asks for its release page alone, and a call with no named release never asks for one. */
function getPagesSchema({
  known,
  release,
}: {
  known: boolean;
  release: boolean;
}): z.ZodType<Partial<ProductPages>> {
  if (known) {
    return schema.pick({ releaseUrl: true });
  }

  return release ? schema : schema.omit({ releaseUrl: true });
}

export type FindProductPagesParams = {
  hints: ProductHints;
  officialDomains: readonly string[];
  /** A saved product missing the learner's release: only that release's page is searched. */
  knownWebsite?: string | null;
  /** Hosts that refused the app and pages that showed it no text, so search looks elsewhere. */
  unreachable?: readonly string[];
  searchTool?: ResearchSearchTool;
  useFallback?: boolean;
  model?: string;
  reasoning?: Reasoning;
  serviceTier?: ServiceTier;
  analytics?: AiGenerationContext;
};

function toUserPrompt({
  hints,
  knownWebsite,
  officialDomains,
  unreachable = [],
}: Pick<
  FindProductPagesParams,
  "hints" | "knownWebsite" | "officialDomains" | "unreachable"
>): string {
  return [
    `TODAY: ${toIsoDay(new Date())}`,
    `PRODUCT:\n${JSON.stringify(hints, null, 2)}`,
    `OFFICIAL_DOMAINS: ${officialDomains.join(", ") || "none"}`,
    knownWebsite && `KNOWN_WEBSITE: ${knownWebsite}`,
    unreachable.length > 0 && `UNREACHABLE: ${unreachable.join(", ")}`,
  ]
    .filter(Boolean)
    .join("\n");
}

/** Addresses on sites no search returned are dropped, since the model invented them. */
export async function findProductPages({
  analytics,
  hints,
  knownWebsite,
  model = defaultModel,
  officialDomains,
  reasoning,
  searchTool = defaultSearchTool,
  serviceTier,
  unreachable = [],
  useFallback,
}: FindProductPagesParams) {
  const userPrompt = toUserPrompt({ hints, knownWebsite, officialDomains, unreachable });

  const variants = {
    known: Boolean(knownWebsite),
    release: hints.release !== null,
    unreachable: unreachable.length > 0,
  };

  const systemPrompt = selectPromptVariants({ template: promptTemplate, variants });

  const { isSearched, output, provenance, searchCalls, usage } = await runSearchTask({
    analytics,
    fallbackModels,
    model,
    reasoning,
    schema: getPagesSchema(variants),
    searchTool,
    serviceTier,
    systemPrompt,
    task: "find-product-pages",
    useFallback,
    userPrompt,
  });

  const keep = (url?: string | null) => (url && isSearched(url) ? url : null);

  return {
    data: {
      brandUrl: keep(output.brandUrl),
      docsUrl: keep(output.docsUrl),
      makerUrls: (output.makerUrls ?? [])
        .flatMap((url) => keep(url) ?? [])
        .slice(0, MAX_MAKER_URLS),
      productUrl: keep(output.productUrl),
      releaseUrl: keep(output.releaseUrl),
      releasesUrl: keep(output.releasesUrl),
      searchCalls,
    },
    provenance,
    systemPrompt,
    usage,
    userPrompt,
  };
}
