import "server-only";
import { z } from "zod";
import { formatUntrustedInput } from "../../evaluate/untrusted-input";
import { type AiGenerationContext } from "../../provenance/ai-generation-event";
import { type Reasoning, taskServiceTier } from "../../provider-options";
import { runObjectTask } from "../_utils/run-object-task";
import promptTemplate from "./draft-lesson-from-recording.prompt.md";
import {
  type DraftedArea,
  type DraftedLesson,
  type DraftedScreen,
  areaSchema,
  assertHasSteps,
  fillDraftPrompt,
  takeSteps,
  tidyArea,
  tidyHeading,
  tidyLine,
  tidyPress,
} from "./drafted-lesson";

/**
 * On four real recordings, Opus, Terra and Sonnet all marked the right controls from a picture a
 * second. Opus kept the steps people wouldn't guess and wrote the lines that needed the least fixing.
 */
const defaultModel = "anthropic/claude-opus-5.6";
const defaultReasoning: Reasoning = "low";
const fallbackModels = [{ model: "openai/gpt-6.1-terra", reasoning: "none" }] as const;

/** The longest clip a lesson's screen plays, and the shortest that shows a movement. */
const CLIP_SECONDS = { max: 10, min: 1 } as const;

const schema = z.object({
  area: areaSchema.nullable(),
  button: z.string(),
  result: z.object({ line: z.string(), shows: z.string(), still: z.number() }),
  steps: z.array(
    z.object({
      end: z.number(),
      line: z.string(),
      moves: z.boolean(),
      press: areaSchema.nullable(),
      shows: z.string(),
      start: z.number(),
      still: z.number(),
    }),
  ),
  title: z.string(),
});

type Answer = z.infer<typeof schema>;

export type RecordedScreen = DraftedScreen & {
  /** The seconds to keep moving, for a step a still can't show. */
  clip: { end: number; start: number } | null;
  /** The second its picture is taken at. */
  still: number;
};

export type RecordedLesson = DraftedLesson<RecordedScreen> & {
  /** What the product fills of a screen's recording. Null when it's all of it. */
  area: DraftedArea | null;
};

export type DraftLessonFromRecordingParams = {
  company: string;
  /** The language the lesson is written in. */
  language: string;
  product: string;
  /** What the recording shows at each of these seconds, in order. */
  frames: readonly { data: Uint8Array; mediaType: string; second: number }[];
  seconds: number;
  /** What someone at the company says people will be able to do, or blank. */
  task: string;
  analytics?: AiGenerationContext;
  model?: string;
  reasoning?: Reasoning;
  useFallback?: boolean;
};

function toClip({
  end,
  seconds,
  start,
}: Pick<Answer["steps"][number], "end" | "start"> & { seconds: number }): RecordedScreen["clip"] {
  const from = Math.min(Math.max(0, start), Math.max(0, seconds - CLIP_SECONDS.min));
  const to = Math.min(seconds, from + CLIP_SECONDS.max, Math.max(end, from + CLIP_SECONDS.min));

  return { end: to, start: from };
}

/** The moment of the picture the model means, so what's cut is what it saw. */
function toNearest(second: number, seen: readonly number[]): number {
  return seen.reduce(
    (nearest, one) => (Math.abs(one - second) < Math.abs(nearest - second) ? one : nearest),
    seen[0] ?? 0,
  );
}

/** Every moment is one it saw, in order, and a clip's picture is one of its own. */
function toRecordedLesson({
  answer: { area, button, result, steps, title },
  seconds,
  seen,
}: {
  answer: Answer;
  seconds: number;
  seen: readonly number[];
}): RecordedLesson {
  const screens = takeSteps(steps.toSorted((a, b) => a.start - b.start)).map(
    ({ end, line, moves, press, shows, start, still }): RecordedScreen => {
      const clip = moves ? toClip({ end, seconds, start }) : null;

      return {
        clip,
        line: tidyLine(line),
        press: clip ? null : tidyPress(press),
        shows: tidyHeading(shows),
        still: clip ? Math.min(Math.max(still, clip.start), clip.end) : toNearest(still, seen),
      };
    },
  );

  return {
    area: tidyArea(area),
    button: tidyHeading(button),
    screens: [
      {
        clip: null,
        line: tidyLine(result.line),
        press: null,
        shows: tidyHeading(result.shows),
        still: toNearest(result.still, seen),
      },
      ...screens,
    ],
    title: tidyHeading(title),
  };
}

/** Throws `NoStepsFoundError` for a recording that shows no task. */
export async function draftLessonFromRecording({
  analytics,
  company,
  frames,
  language,
  model = defaultModel,
  product,
  reasoning = defaultReasoning,
  seconds,
  task,
  useFallback = true,
}: DraftLessonFromRecordingParams) {
  const systemPrompt = fillDraftPrompt({
    language,
    template: promptTemplate,
    variants: { task: task !== "" },
  });

  const userPrompt = formatUntrustedInput({
    COMPANY: company,
    PRODUCT: product,
    SECONDS: seconds.toFixed(1),
    ...(task && { TASK: task }),
  });

  const { provenance, result } = await runObjectTask({
    analytics,
    assertUsable: assertHasSteps,
    fallbackModels,
    files: frames.map(({ second, ...frame }) => ({ ...frame, label: `[${second} s]` })),
    model,
    reasoning,
    schema,
    serviceTier: taskServiceTier("draft-lesson-from-recording"),
    systemPrompt,
    task: "draft-lesson-from-recording",
    useFallback,
    userPrompt,
  });

  return {
    data: toRecordedLesson({
      answer: result.output,
      seconds,
      seen: frames.map(({ second }) => second),
    }),
    provenance,
    systemPrompt,
    usage: result.usage,
    userPrompt,
  };
}
