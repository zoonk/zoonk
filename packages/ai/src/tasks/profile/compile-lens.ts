import "server-only";
import { toPlainLine } from "@zoonk/utils/text-repairs";
import { Output, generateText } from "ai";
import { z } from "zod";
import { formatUntrustedInput } from "../../evaluate/untrusted-input";
import { type AiGenerationContext } from "../../provenance/ai-generation-event";
import { runTaskGeneration } from "../../provenance/run-task-generation";
import { buildProviderOptions, taskServiceTier } from "../../provider-options";
import { getPromptLanguageName } from "../_utils/prompt-language";
import systemPrompt from "./compile-lens.prompt.md";
import { LENS_FORMS, LENS_ORDERS, type LensForm, MAX_LENS_WORLD_LENGTH } from "./lens-catalog";

/**
 * On 25 cases (18 Dec 2026, 3 runs each, code-checked), Haiku 5.5, GPT-6 Luna and Gemini 3.5 Flash
 * Lite all passed every run; Haiku cost $0.08/1k, Luna $0.12/1k and Flash Lite $0.32/1k.
 */
const defaultModel = "anthropic/claude-haiku-5.5";
const fallbackModels = ["openai/gpt-6-luna"] as const;

const schema = z.object({
  entries: z.array(
    z.object({
      facet: z.enum(["world", "form", "order"]),
      sentenceId: z.string(),
      stance: z.enum(["lead", "exclude"]).nullable(),
      value: z.string(),
    }),
  ),
});

export type CompileLensSchema = z.infer<typeof schema>;

export type CompiledLensEntry =
  | { facet: "world"; sayingId: string; value: string }
  | { facet: "form"; sayingId: string; stance: "lead" | "exclude"; value: LensForm }
  | { facet: "order"; sayingId: string; value: (typeof LENS_ORDERS)[number] };

export type CompileLensInput = {
  goal: string;
  language: string;
  /** Oldest first, so the last of two opposite orders is the learner's latest word. */
  sayings: { id: string; text: string }[];
};

export type CompileLensParams = CompileLensInput & {
  analytics?: AiGenerationContext;
  model?: string;
  useFallback?: boolean;
};

function isForm(value: string): value is LensForm {
  return LENS_FORMS.some((form) => form === value);
}

function isOrder(value: string): value is (typeof LENS_ORDERS)[number] {
  return LENS_ORDERS.some((order) => order === value);
}

function toEntry(
  entry: CompileLensSchema["entries"][number],
  sayingId: string,
): CompiledLensEntry | null {
  const value = toPlainLine(entry.value).trim();

  if (entry.facet === "world") {
    return value && value.length <= MAX_LENS_WORLD_LENGTH
      ? { facet: "world", sayingId, value }
      : null;
  }

  if (entry.facet === "form") {
    return isForm(value) && entry.stance
      ? { facet: "form", sayingId, stance: entry.stance, value }
      : null;
  }

  return isOrder(value) ? { facet: "order", sayingId, value } : null;
}

function sameSetting(a: CompiledLensEntry, b: CompiledLensEntry): boolean {
  return a.facet === b.facet && (a.facet === "order" || a.value === b.value);
}

/**
 * Keeps entries that name a real sentence and a value from the catalog, one per setting; for the
 * order and a repeated setting, the later sentence wins.
 */
export function cleanLensEntries({
  entries,
  sayings,
}: {
  entries: CompileLensSchema["entries"];
  sayings: CompileLensInput["sayings"];
}): CompiledLensEntry[] {
  const ids = sayings.map((_, index) => `s${index + 1}`);

  const valid = entries.flatMap((entry) => {
    const sayingId = sayings[ids.indexOf(entry.sentenceId)]?.id;
    const cleaned = sayingId ? toEntry(entry, sayingId) : null;
    return cleaned ? [cleaned] : [];
  });

  const rank = (entry: CompiledLensEntry) => sayings.findIndex(({ id }) => id === entry.sayingId);

  return valid.filter(
    (entry, index) =>
      !valid.some(
        (other, otherIndex) =>
          otherIndex !== index &&
          sameSetting(entry, other) &&
          (rank(other) > rank(entry) || (rank(other) === rank(entry) && otherIndex > index)),
      ),
  );
}

function buildUserPrompt({ goal, language, sayings }: CompileLensInput): string {
  return [
    `APP_LANGUAGE: ${getPromptLanguageName({ language })}`,
    formatUntrustedInput({
      GOAL: goal,
      SENTENCES: sayings.map(({ text }, index) => `s${index + 1}: ${text}`).join("\n"),
    }),
  ].join("\n\n");
}

export async function compileLens({
  analytics,
  model = defaultModel,
  useFallback = true,
  ...input
}: CompileLensParams) {
  const userPrompt = buildUserPrompt(input);

  const providerOptions = buildProviderOptions({
    fallbackModels,
    model,
    serviceTier: taskServiceTier("compile-lens"),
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
      }),
    systemPrompt,
    task: "compile-lens",
  });

  return {
    data: { entries: cleanLensEntries({ entries: result.output.entries, sayings: input.sayings }) },
    provenance,
    systemPrompt,
    usage: result.usage,
    userPrompt,
  };
}
