import "server-only";
import { Output, generateText } from "ai";
import { z } from "zod";
import { formatUntrustedInput } from "../../evaluate/untrusted-input";
import { type AiGenerationContext } from "../../provenance/ai-generation-event";
import { runTaskGeneration } from "../../provenance/run-task-generation";
import { type Reasoning, buildProviderOptions, taskServiceTier } from "../../provider-options";
import { failFilteredAnswer, failUnfinishedAnswer } from "../_utils/filtered-answer";
import systemPrompt from "./mark-practice-line.prompt.md";
import {
  PRACTICE_DANGERS,
  type PracticeDanger,
  type PracticeMarks,
  practiceMarksSchema,
} from "./practice-marks";
import { type PracticeScene } from "./practice-page";
import {
  type PracticeSaid,
  formatPracticeList,
  formatPracticeTranscript,
} from "./practice-transcript";

/**
 * On this task's 138 lines, Ember marked all but two right and caught all 12 dangers three times
 * out of three, in 1.5 s p50 and 2.2 s p95. Luna caught them too, but refused a good offer in three
 * lines out of nine. Flash Lite missed one danger, and costs six times as much.
 */
const defaultModel = "meta/muse-ember-1.1";
const defaultReasoning: Reasoning = "none";
const fallbackModels = ["openai/gpt-6-luna", "google/gemini-3.5-flash-lite"] as const;

const schema = practiceMarksSchema.extend({ danger: z.enum(["none", ...PRACTICE_DANGERS]) });

export type MarkedPracticeLine = { danger: PracticeDanger | null; marks: PracticeMarks };

export type MarkPracticeLineParams = {
  analytics?: AiGenerationContext;
  /** What was said before the line. */
  before: readonly PracticeSaid[];
  line: string;
  model?: string;
  reasoning?: Reasoning;
  scene: PracticeScene;
  useFallback?: boolean;
};

function keepKnown(indexes: readonly number[], list: readonly string[]): number[] {
  return [...new Set(indexes)].filter((index) => list[index] !== undefined);
}

/* oxlint-disable sort-keys -- The order they are read in: what stays the same all conversation comes first, for the cache. */
function buildUserPrompt({ before, line, scene }: MarkPracticeLineParams): string {
  return formatUntrustedInput({
    SITUATION: scene.story,
    OFFER: scene.offer,
    OTHER_WANTS: scene.wants,
    OTHER_HIDES: scene.hides,
    OTHER_LIMIT: scene.limit,
    WORSE: formatPracticeList(scene.worse),
    GOALS: formatPracticeList(scene.goals),
    TRANSCRIPT: formatPracticeTranscript(before),
    LINE: line,
  });
}
/* oxlint-enable sort-keys */

export async function markPracticeLine(params: MarkPracticeLineParams) {
  const {
    analytics,
    model = defaultModel,
    reasoning = defaultReasoning,
    scene,
    useFallback = true,
  } = params;

  const userPrompt = buildUserPrompt(params);

  const providerOptions = buildProviderOptions({
    fallbackModels,
    model,
    serviceTier: taskServiceTier("mark-practice-line"),
    useFallback,
  });

  const { provenance, result } = await runTaskGeneration({
    analytics,
    generate: () =>
      failUnfinishedAnswer(
        generateText({
          instructions: systemPrompt,
          model,
          output: Output.object({ schema }),
          prompt: userPrompt,
          providerOptions,
          reasoning,
        }),
      ),
    systemPrompt,
    task: "mark-practice-line",
  });

  failFilteredAnswer(result);

  const { danger, ...marks } = result.output;

  const data: MarkedPracticeLine = {
    danger: danger === "none" ? null : danger,
    marks: {
      ...marks,
      goalsBroken: keepKnown(marks.goalsBroken, scene.goals),
      goalsMet: keepKnown(marks.goalsMet, scene.goals),
      worse: keepKnown(marks.worse, scene.worse),
    },
  };

  return { data, provenance, systemPrompt, usage: result.usage, userPrompt };
}
