import "server-only";
import { z } from "zod";
import { formatUntrustedInput } from "../../evaluate/untrusted-input";
import { type AiGenerationContext } from "../../provenance/ai-generation-event";
import { type Reasoning, taskServiceTier } from "../../provider-options";
import { runObjectTask } from "../_utils/run-object-task";
import promptTemplate from "./pick-company-pages.prompt.md";

/** In its eval, the only one of three cheap models that took no page about something else, in about a second. */
const defaultModel = "openai/gpt-6-luna";
const defaultReasoning: Reasoning = "none";
const fallbackModels = ["google/gemini-3.5-flash-lite"] as const;

const schema = z.object({ pages: z.array(z.int()) });

export type PickCompanyPagesParams = {
  /** The most pages the writer can use. */
  limit: number;
  need: string;
  /** Numbered from 1 in this order. */
  pages: readonly { address: string | null; title: string }[];
  model?: string;
  reasoning?: Reasoning;
  useFallback?: boolean;
  analytics?: AiGenerationContext;
};

function formatPages(pages: PickCompanyPagesParams["pages"]): string {
  return pages
    .map(({ address, title }, index) =>
      [`${index + 1}.`, title, address && `(${address})`].filter(Boolean).join(" "),
    )
    .join("\n");
}

export async function pickCompanyPages({
  analytics,
  limit,
  model = defaultModel,
  need,
  pages,
  reasoning = defaultReasoning,
  useFallback = true,
}: PickCompanyPagesParams) {
  const systemPrompt = promptTemplate.replace("{{LIMIT}}", String(limit));
  const userPrompt = formatUntrustedInput({ NEED: need, PAGES: formatPages(pages) });

  const { provenance, result } = await runObjectTask({
    analytics,
    fallbackModels,
    libraryInput: true,
    model,
    reasoning,
    schema,
    serviceTier: taskServiceTier("pick-company-pages"),
    systemPrompt,
    task: "pick-company-pages",
    useFallback,
    userPrompt,
  });

  const known = result.output.pages.filter((page) => page >= 1 && page <= pages.length);

  return {
    data: { pages: [...new Set(known)].slice(0, limit) },
    provenance,
    systemPrompt,
    usage: result.usage,
    userPrompt,
  };
}
