import "server-only";
import { z } from "zod";
import { formatUntrustedInput } from "../../evaluate/untrusted-input";
import { type AiGenerationContext } from "../../provenance/ai-generation-event";
import { type Reasoning, taskServiceTier } from "../../provider-options";
import systemPrompt from "./find-role-brand.prompt.md";
import { runSearchTask } from "./run-search-task";

/** Luna gave the official site, or rightly none, for all 40 names on December 28, 2026. */
const defaultModel = "openai/gpt-6-luna";
const fallbackModels = ["google/gemini-3.5-flash-lite"] as const;
const schema = z.object({ website: z.string().nullable() });

type RoleBrandHints = {
  city: string | null;
  country: string | null;
  kind: "school" | "work";
  name: string;
};

export type RoleBrandParams = RoleBrandHints & {
  analytics?: AiGenerationContext;
  model?: string;
  reasoning?: Reasoning;
  useFallback?: boolean;
};

function toHome(website: string | null, isSearched: (url: string) => boolean) {
  if (!website || !URL.canParse(website) || !isSearched(website)) {
    return null;
  }

  const url = new URL(website);

  return url.protocol === "https:" && !url.username && !url.password && !url.port
    ? url.origin
    : null;
}

export async function findRoleBrand({
  analytics,
  city,
  country,
  kind,
  model = defaultModel,
  name,
  reasoning = "none",
  useFallback,
}: RoleBrandParams) {
  const userPrompt = formatUntrustedInput({
    kind,
    name,
    ...(city && { city }),
    ...(country && { country }),
  });

  const { isSearched, output, provenance, usage } = await runSearchTask({
    analytics,
    fallbackModels,
    model,
    reasoning,
    schema,
    searchTool: "parallel",
    serviceTier: taskServiceTier("find-role-brand"),
    systemPrompt,
    task: "find-role-brand",
    useFallback,
    userPrompt,
  });

  return {
    data: { website: toHome(output.website, isSearched) },
    provenance,
    systemPrompt,
    usage,
    userPrompt,
  };
}
