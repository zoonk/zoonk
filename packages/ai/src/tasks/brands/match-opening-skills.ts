import "server-only";
import { z } from "zod";
import { formatUntrustedInput } from "../../evaluate/untrusted-input";
import { type AiGenerationContext } from "../../provenance/ai-generation-event";
import { type Reasoning, taskServiceTier } from "../../provider-options";
import { runObjectTask } from "../_utils/run-object-task";
import systemPrompt from "./match-opening-skills.prompt.md";

const defaultModel = "openai/gpt-6-luna";
const defaultReasoning: Reasoning = "none";
const fallbackModels = ["anthropic/claude-haiku-5.5"] as const;

const schema = z.object({
  lines: z.array(z.object({ number: z.int(), skills: z.array(z.int()) })),
});

export type MatchOpeningSkillsParams = {
  job: string;
  /** What the posting asks for, in the company's words. */
  lines: readonly string[];
  skills: readonly { lesson: string; name: string }[];
  model?: string;
  reasoning?: Reasoning;
  useFallback?: boolean;
  analytics?: AiGenerationContext;
};

/** For each line, the places in `skills` of those that together are what it asks for. */
export async function matchOpeningSkills({
  analytics,
  job,
  lines,
  model = defaultModel,
  reasoning = defaultReasoning,
  skills,
  useFallback = true,
}: MatchOpeningSkillsParams) {
  const userPrompt = formatUntrustedInput({
    JOB: job,
    LINES: lines.map((line, index) => `${index + 1}. ${line}`).join("\n"),
    SKILLS: skills.map(({ lesson, name }, index) => `${index + 1}. ${name} (${lesson})`).join("\n"),
  });

  const { provenance, result } = await runObjectTask({
    analytics,
    fallbackModels,
    libraryInput: true,
    model,
    reasoning,
    schema,
    serviceTier: taskServiceTier("match-opening-skills"),
    systemPrompt,
    task: "match-opening-skills",
    useFallback,
    userPrompt,
  });

  const matched = new Map(result.output.lines.map((line) => [line.number, line.skills]));

  return {
    data: {
      lines: lines.map((_line, index) =>
        [...new Set(matched.get(index + 1))]
          .map((number) => number - 1)
          .filter((skill) => skill >= 0 && skill < skills.length),
      ),
    },
    provenance,
    systemPrompt,
    usage: result.usage,
    userPrompt,
  };
}
