import "server-only";
import { toPlainLine } from "@zoonk/utils/text-repairs";
import { z } from "zod";
import { formatUntrustedInput } from "../../evaluate/untrusted-input";
import { type AiGenerationContext } from "../../provenance/ai-generation-event";
import { type Reasoning, type ServiceTier } from "../../provider-options";
import { UnusableOutputError } from "../../unusable-output";
import { getPromptLanguageName } from "../_utils/prompt-language";
import { runObjectTask } from "../_utils/run-object-task";
import systemPrompt from "./goal-connections.prompt.md";

/**
 * Written in the background for one learner's plan, so the cheapest model that says each lesson's
 * role truly wins: Luna at low (comparison `luna-low-sentence-per-skill-v3`, 5 Dec 2026). Haiku 5.5
 * overclaimed more, so it only backs Luna up.
 */
const defaultModel = "openai/gpt-6-luna";
const defaultReasoning: Reasoning = "low";
const fallbackModels = ["anthropic/claude-haiku-5.5"] as const;

/** What the model writes: each skill's sentence under its key. */
type ConnectionsOutput = { connections: Record<string, string> };

/** Every skill gets its key and a sentence, so no lesson of the plan goes without one. */
function toSchema(skills: readonly ConnectionSkill[]) {
  return z.object({
    connections: z.object(Object.fromEntries(skills.map((skill) => [skill.key, z.string()]))),
  });
}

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

/** Each skill's sentence by its key. */
export type GoalConnections = Record<string, string>;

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

function normalizeGoalConnections({
  output,
  skills,
}: {
  output: ConnectionsOutput;
  skills: readonly ConnectionSkill[];
}): GoalConnections {
  return Object.fromEntries(
    skills.map((skill) => {
      const text = toPlainLine(output.connections[skill.key] ?? "");

      // Every skill of a narrow goal's path is there for its question, so a blank one is a bad
      // answer: the step throws and runs again instead of leaving that lesson unexplained.
      if (text.length === 0) {
        throw new UnusableOutputError(
          `The goal connections left skill ${skill.key} without a sentence.`,
        );
      }

      return [skill.key, text];
    }),
  );
}

/**
 * One sentence per skill of a plan that answers one narrow question, on what the skill settles in
 * it. The plan keeps them, never the shared skill or its lessons.
 */
export async function writeGoalConnections(params: GoalConnectionsParams) {
  const {
    analytics,
    model = defaultModel,
    reasoning = defaultReasoning,
    serviceTier,
    useFallback = true,
  } = params;

  const userPrompt = buildUserPrompt(params);

  const { provenance, result } = await runObjectTask({
    analytics,
    fallbackModels,
    libraryInput: true,
    model,
    reasoning,
    schema: toSchema(params.skills),
    serviceTier,
    systemPrompt,
    task: "goal-connections",
    useFallback,
    userPrompt,
  });

  const data = normalizeGoalConnections({ output: result.output, skills: params.skills });

  return { data, provenance, systemPrompt, usage: result.usage, userPrompt };
}
