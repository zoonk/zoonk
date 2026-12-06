import "server-only";
import { z } from "zod";
import { type AiGenerationContext } from "../../provenance/ai-generation-event";
import { type Reasoning, type ServiceTier } from "../../provider-options";
import { type ResearchSearchTool } from "../research/research-search-tools";
import { runSearchTask } from "../research/run-search-task";
import systemPrompt from "./find-data-table.prompt.md";

// Terra found the exact Census export on both runs. Haiku matched its overall score at lower cost. Eval: results/find-data-table.
const defaultModel = "openai/gpt-6.1-terra";
const fallbackModels = ["anthropic/claude-haiku-5.5"] as const;
const defaultSearchTool: ResearchSearchTool = "parallel";

const MAX_STEPS = 8;
const MAX_TABLES = 3;

const tableSchema = z.object({
  artifactUrl: z.string(),
  official: z.boolean(),
  pageUrl: z.string().nullable(),
  reason: z.string(),
  title: z.string(),
});

const schema = z.object({ tables: z.array(tableSchema) });

export type FoundDataTable = z.infer<typeof tableSchema>;

/** What `name-data` named, in the publisher's language. */
export type DataTableSearchRequest = {
  country: string;
  language: string;
  publisher: string;
  publication: string;
  measure: string;
  population: string | null;
  geography: string | null;
  period: string;
  officialDomains: readonly string[];
  queries: readonly string[];
};

export type FindDataTableParams = {
  request: DataTableSearchRequest;
  searchTool?: ResearchSearchTool;
  useFallback?: boolean;
  model?: string;
  reasoning?: Reasoning;
  serviceTier?: ServiceTier;
  analytics?: AiGenerationContext;
  privateInput?: boolean;
};

function buildUserPrompt(request: DataTableSearchRequest): string {
  return [
    `TODAY: ${new Date().toISOString().slice(0, 10)}`,
    `REQUEST:\n${JSON.stringify(request, null, 2)}`,
  ].join("\n");
}

/**
 * Each address must sit on a site a search returned, or on a subdomain of an official domain a
 * search returned, since a publisher's API often has its own; the rest were invented and are dropped.
 */
export async function findDataTable({
  analytics,
  model = defaultModel,
  privateInput = false,
  reasoning,
  request,
  searchTool = defaultSearchTool,
  serviceTier,
  useFallback,
}: FindDataTableParams) {
  const userPrompt = buildUserPrompt(request);

  const { isSearchedSite, output, provenance, searchCalls, usage } = await runSearchTask({
    analytics,
    fallbackModels,
    libraryInput: !privateInput,
    maxSteps: MAX_STEPS,
    model,
    reasoning,
    schema,
    searchTool,
    serviceTier,
    systemPrompt,
    task: "find-data-table",
    useFallback,
    userPrompt,
  });

  const domains = request.officialDomains;

  const tables = output.tables
    .filter(
      (table) =>
        isSearchedSite({ domains, url: table.artifactUrl }) &&
        (table.pageUrl === null || isSearchedSite({ domains, url: table.pageUrl })),
    )
    .slice(0, MAX_TABLES);

  return { data: { searchCalls, tables }, provenance, systemPrompt, usage, userPrompt };
}
