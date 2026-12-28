import "server-only";
import { z } from "zod";
import { type AiGenerationContext } from "../../provenance/ai-generation-event";
import { type CallWait, type Reasoning, chooseServiceTier } from "../../provider-options";
import { runObjectTask } from "../_utils/run-object-task";
import systemPrompt from "./icon-match.prompt.md";
import { type IconNeed } from "./icon-need";

/**
 * In the icon-match eval, Luna at minimal reasoning scored highest. Haiku 5.5, a little cheaper,
 * and Gemini 3.5 Flash-Lite, dearer, scored lower, both at minimal too.
 */
const defaultModel = "openai/gpt-6-luna";
const defaultReasoning: Reasoning = "minimal";
const fallbackModels = ["anthropic/claude-haiku-5.5", "google/gemini-3.5-flash-lite"] as const;

const schema = z.object({
  needs: z.array(z.object({ need: z.int(), reuse: z.string().nullable() })),
});

export type IconCandidate = { id: string; name: string; tags: string[] };

type IconMatchNeed = { candidates: IconCandidate[]; need: IconNeed; usedFor: string };

export type IconMatchParams = {
  needs: IconMatchNeed[];
  analytics?: AiGenerationContext;
  model?: string;
  reasoning?: Reasoning;
  useFallback?: boolean;
  wait?: CallWait;
};

function formatNeed({ candidates, need, usedFor }: IconMatchNeed, index: number): string {
  const library = candidates.map(
    (icon) => `  ${icon.id}: ${icon.name}; tags: ${icon.tags.join(", ")}`,
  );

  return [
    `NEED ${index + 1}: "${need.name}" (also: ${need.searchWords.join(", ")})`,
    `USED FOR: ${usedFor}`,
    `LIBRARY:\n${library.join("\n")}`,
  ].join("\n");
}

/**
 * In the order of `needs`: a library icon's id, only one of that need's own candidates, or null.
 * The prompt keeps the no-training filter: library icons may come from private lessons.
 */
export async function matchLessonIcons({
  analytics,
  model = defaultModel,
  needs,
  reasoning = defaultReasoning,
  useFallback = true,
  wait = "soon",
}: IconMatchParams) {
  const userPrompt = needs.map((need, index) => formatNeed(need, index)).join("\n\n");

  const { provenance, result } = await runObjectTask({
    analytics,
    fallbackModels,
    model,
    reasoning,
    schema,
    serviceTier: chooseServiceTier({ wait }),
    systemPrompt,
    task: "icon-match",
    useFallback,
    userPrompt,
  });

  const answers = new Map(result.output.needs.map((answer) => [answer.need, answer.reuse]));

  const data = needs.map(({ candidates }, index) => {
    const reuse = answers.get(index + 1);
    return candidates.some((icon) => icon.id === reuse) ? (reuse ?? null) : null;
  });

  return { data, provenance, systemPrompt, usage: result.usage, userPrompt };
}
