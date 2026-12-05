import "server-only";
import { toPlainLine } from "@zoonk/utils/text-repairs";
import { type LanguageModelUsage, Output, generateText } from "ai";
import { z } from "zod";
import { formatUntrustedInput } from "../../evaluate/untrusted-input";
import { type AiGenerationContext } from "../../provenance/ai-generation-event";
import { runTaskGeneration } from "../../provenance/run-task-generation";
import { type Reasoning, type ServiceTier, buildProviderOptions } from "../../provider-options";
import { getPromptLanguageName } from "../_utils/prompt-language";
import systemPrompt from "./goal-connections.prompt.md";

const defaultModel = "openai/gpt-6-luna";
const defaultReasoning: Reasoning = "low";
const fallbackModels = ["anthropic/claude-haiku-5.5"] as const;

const schema = z.object({
  connections: z.array(z.object({ connection: z.string().nullable(), key: z.string() })),
});

/** A skill of the plan as the shared Library names it: never the learner's own words. */
export type ConnectionSkill = {
  description: string;
  key: string;
  name: string;
  /** Keys of the later skills that build on it. */
  neededBy: readonly string[];
  outcome: boolean;
};

export type GoalConnectionsInput = {
  /** The goal's general form, never the learner's words. */
  goal: string;
  language: string;
  skills: readonly ConnectionSkill[];
};

export type GoalConnectionsParams = GoalConnectionsInput & {
  analytics?: AiGenerationContext;
  model?: string;
  reasoning?: Reasoning;
  serviceTier?: ServiceTier;
  useFallback?: boolean;
};

/** Each skill's sentence by its key; a skill the model skipped or left empty has none. */
export type GoalConnections = Record<string, string | null>;

function formatSkill(skill: ConnectionSkill): string {
  const marks = [
    skill.outcome ? "outcome" : null,
    skill.neededBy.length > 0 ? `needed by ${skill.neededBy.join(", ")}` : null,
  ].filter(Boolean);

  return [skill.key, skill.name, skill.description, ...marks].join(" | ");
}

function buildUserPrompt(input: GoalConnectionsInput): string {
  return `
    LANGUAGE: ${getPromptLanguageName({ language: input.language })}

${formatUntrustedInput({ GOAL: input.goal, SKILLS: input.skills.map(formatSkill).join("\n") })}
  `;
}

/** @internal */
export function normalizeGoalConnections({
  output,
  skills,
}: {
  output: z.infer<typeof schema>;
  skills: readonly ConnectionSkill[];
}): GoalConnections {
  const written = new Map(output.connections.map((entry) => [entry.key.trim(), entry.connection]));

  return Object.fromEntries(
    skills.map((skill) => {
      const text = toPlainLine(written.get(skill.key) ?? "");
      return [skill.key, text.length > 0 ? text : null];
    }),
  );
}

/**
 * One sentence per skill of a plan that answers one narrow question, on what the skill settles in
 * it. The plan keeps them, never the shared skill or its lessons.
 */
export async function writeGoalConnections(
  params: GoalConnectionsParams,
): Promise<{
  data: GoalConnections;
  provenance: Awaited<ReturnType<typeof runTaskGeneration>>["provenance"];
  systemPrompt: string;
  usage: LanguageModelUsage;
  userPrompt: string;
}> {
  const {
    analytics,
    model = defaultModel,
    reasoning = defaultReasoning,
    serviceTier,
    useFallback = true,
  } = params;

  const userPrompt = buildUserPrompt(params);

  const providerOptions = buildProviderOptions({
    fallbackModels,
    model,
    reasoning,
    serviceTier,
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
    libraryInput: true,
    systemPrompt,
    task: "goal-connections",
  });

  const data = normalizeGoalConnections({ output: result.output, skills: params.skills });

  return { data, provenance, systemPrompt, usage: result.usage, userPrompt };
}
