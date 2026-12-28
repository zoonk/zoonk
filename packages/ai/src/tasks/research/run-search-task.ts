import "server-only";
import { Output, type ToolSet, generateText, isStepCount } from "ai";
import { type z } from "zod";
import { type AiGenerationContext } from "../../provenance/ai-generation-event";
import { runTaskGeneration } from "../../provenance/run-task-generation";
import { type Reasoning, type ServiceTier, buildProviderOptions } from "../../provider-options";
import {
  type ResearchSearchTool,
  buildResearchSearchTools,
  collectSearchedHosts,
  isOnSearchedHost,
  isOnSearchedSite,
} from "./research-search-tools";

// Gateway searches run inside a single SDK step. Only local tools need another step.
const MAX_STEPS_WITH_LOCAL_TOOLS = 8;

/**
 * A page on a site no search returned was invented, so a task keeps only what `isSearched` passes.
 */
export async function runSearchTask<T>({
  abortSignal,
  analytics,
  fallbackModels,
  libraryInput,
  model,
  reasoning,
  serviceTier,
  schema,
  searchTool,
  systemPrompt,
  task,
  tools,
  useFallback = true,
  userPrompt,
}: {
  abortSignal?: AbortSignal;
  analytics?: AiGenerationContext;
  fallbackModels: readonly string[];
  /** The prompt holds public documents alone (see `runTaskGeneration`). */
  libraryInput?: boolean;
  model: string;
  reasoning?: Reasoning;
  serviceTier: ServiceTier | undefined;
  schema: z.ZodType<T>;
  searchTool: ResearchSearchTool;
  systemPrompt: string;
  task: string;
  /** Read like search results: an address one returns isn't invented. */
  tools?: ToolSet;
  useFallback?: boolean;
  userPrompt: string;
}) {
  const { provenance, result } = await runTaskGeneration({
    analytics,
    generate: () =>
      generateText({
        abortSignal,
        instructions: systemPrompt,
        model,
        output: Output.object({ schema }),
        prompt: userPrompt,
        providerOptions: buildProviderOptions({
          fallbackModels,
          model,
          serviceTier,
          // A `native` search tool belongs to the requested model's provider alone.
          useFallback: useFallback && searchTool !== "native",
        }),
        reasoning,
        stopWhen: tools ? isStepCount(MAX_STEPS_WITH_LOCAL_TOOLS) : undefined,
        tools: { ...buildResearchSearchTools({ model, searchTool }), ...tools },
      }),
    libraryInput,
    promptVersion: `search:${searchTool}`,
    systemPrompt,
    task,
  });

  if (
    result.steps.some((step) =>
      step.content.some((part) => part.type === "tool-error" && part.toolName === "web_search"),
    )
  ) {
    throw new Error("The web search failed");
  }

  const hosts = collectSearchedHosts({
    sources: result.sources,
    toolOutputs: result.steps.flatMap((step): unknown[] =>
      step.toolResults.map((tool): unknown => tool.output),
    ),
  });

  return {
    isSearched: (url: string) => isOnSearchedHost({ hosts, url }),
    isSearchedSite: ({ domains, url }: { domains: readonly string[]; url: string }) =>
      isOnSearchedSite({ domains, hosts, url }),
    output: result.output,
    provenance,
    searchCalls: result.steps
      .flatMap((step) => step.toolCalls)
      .filter((call) => call.providerExecuted).length,
    usage: result.usage,
  };
}
