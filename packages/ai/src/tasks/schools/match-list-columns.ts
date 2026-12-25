import "server-only";
import { Output, generateText } from "ai";
import { z } from "zod";
import { formatUntrustedInput } from "../../evaluate/untrusted-input";
import { type AiGenerationContext } from "../../provenance/ai-generation-event";
import { runTaskGeneration } from "../../provenance/run-task-generation";
import { type Reasoning, buildProviderOptions, taskServiceTier } from "../../provider-options";
import systemPrompt from "./match-list-columns.prompt.md";

const defaultModel = "openai/gpt-6-luna";
const fallbackModels = ["google/gemini-3.5-flash-lite"] as const;

const PEOPLE = ["father", "guardian", "mother", "person", "teacher"] as const;

const MEANINGS = [
  "address",
  "birthDate",
  "calledName",
  "class",
  "email",
  "familyName",
  "givenName",
  "grade",
  "language",
  "name",
  "officialNumber",
  "phone",
  "relation",
  "role",
  "rollNumber",
  "shift",
  "status",
  "subject",
] as const;

const schema = z.object({
  columns: z.array(
    z.object({
      heading: z.int().describe("Its place in HEADINGS, from 0"),
      nth: z.int(),
      of: z.enum(PEOPLE),
      what: z.enum(MEANINGS).nullable(),
    }),
  ),
});

export type ListColumnsSchema = z.infer<typeof schema>;

export type MatchListColumnsParams = {
  analytics?: AiGenerationContext;
  /** `shapes` are values with every letter and digit replaced: no name may reach this task. */
  headings: { heading: string; shapes: string[] }[];
  known: string[];
  model?: string;
  reasoning?: Reasoning;
  useFallback?: boolean;
};

export async function matchListColumns({
  analytics,
  headings,
  known,
  model = defaultModel,
  reasoning = "low",
  useFallback = true,
}: MatchListColumnsParams) {
  const userPrompt = formatUntrustedInput({
    HEADINGS: JSON.stringify(headings),
    KNOWN: JSON.stringify(known),
  });

  const providerOptions = buildProviderOptions({
    fallbackModels,
    model,
    serviceTier: taskServiceTier("match-list-columns"),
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
        reasoning,
      }),
    libraryInput: false,
    systemPrompt,
    task: "match-list-columns",
  });

  return { data: result.output, provenance, systemPrompt, usage: result.usage, userPrompt };
}
