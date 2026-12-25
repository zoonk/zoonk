import "server-only";
import { z } from "zod";
import { formatUntrustedInput } from "../../evaluate/untrusted-input";
import { type AiGenerationContext } from "../../provenance/ai-generation-event";
import { taskServiceTier } from "../../provider-options";
import { runObjectTask } from "../_utils/run-object-task";
import systemPrompt from "./background-placement.prompt.md";

/**
 * On 24 cases × 3 runs (5 Dec 2026), Haiku 5.5 and Luna were both right on all 72, Haiku at a
 * quarter of Luna's cost ($0.05 vs $0.20 per 1k, p50 0.95s). On the first prompt, Luna and Flash
 * Lite each offered a salesperson learning statistics placement in one run of three.
 */
const defaultModel = "anthropic/claude-haiku-5.5";
const fallbackModels = ["openai/gpt-6-luna"] as const;

const schema = z.object({ covers: z.boolean() });

export type BackgroundPlacementResult = z.infer<typeof schema>;

type BackgroundPlacementInput = {
  goal: string;
  goalKind: "exam" | "learn";
  job: string | null;
  levelNote: string | null;
  /** One line per field, as `field` or `field: subject`. */
  studies: string[];
  workStatus: "neither" | "student" | "work" | "workAndStudy" | null;
};

export type BackgroundPlacementParams = BackgroundPlacementInput & {
  analytics?: AiGenerationContext;
  model?: string;
  useFallback?: boolean;
};

function buildUserPrompt({
  goal,
  goalKind,
  job,
  levelNote,
  studies,
  workStatus,
}: BackgroundPlacementInput): string {
  return [
    `GOAL_KIND: ${goalKind}`,
    formatUntrustedInput({
      GOAL: goal,
      JOB: job ?? "",
      LEVEL_NOTE: levelNote ?? "",
      STUDIES: studies.join("\n"),
      WORK_STATUS: workStatus ?? "unknown",
    }),
  ].join("\n\n");
}

export async function judgeBackgroundPlacement({
  analytics,
  model = defaultModel,
  useFallback = true,
  ...input
}: BackgroundPlacementParams) {
  const userPrompt = buildUserPrompt(input);

  const { provenance, result } = await runObjectTask({
    analytics,
    fallbackModels,
    model,
    schema,
    serviceTier: taskServiceTier("background-placement"),
    systemPrompt,
    task: "background-placement",
    useFallback,
    userPrompt,
  });

  const data: BackgroundPlacementResult = result.output;

  return { data, provenance, systemPrompt, usage: result.usage, userPrompt };
}
