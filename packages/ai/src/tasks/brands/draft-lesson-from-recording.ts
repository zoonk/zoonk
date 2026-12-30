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
 * Only Google's and Meta's models watch a recording. Neon found 16 of 16 steps of two real ones, with
 * every control it marked in its place. It has no fallback, since no other maker's was tried on them.
 */
const defaultModel = "google/gemini-4-neon";
const defaultReasoning: Reasoning = "medium";
const fallbackModels = [] as const;

/** One picture a second, what it takes unasked, misses what a press on a screen changes at once. */
const FRAMES_PER_SECOND = 2;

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
  recording: { data: Uint8Array; mediaType: string };
  seconds: number;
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

/** Every moment is in the recording and in order, and a clip's picture is one of its own. */
export function toRecordedLesson({
  answer: { area, button, result, steps, title },
  seconds,
}: {
  answer: Answer;
  seconds: number;
}): RecordedLesson {
  const within = (second: number) => Math.min(Math.max(0, second), seconds);

  const screens = takeSteps(steps.toSorted((a, b) => a.start - b.start)).map(
    ({ end, line, moves, press, shows, start, still }): RecordedScreen => {
      const clip = moves ? toClip({ end, seconds, start }) : null;

      return {
        clip,
        line: tidyLine(line),
        press: clip ? null : tidyPress(press),
        shows: tidyHeading(shows),
        still: clip ? Math.min(Math.max(still, clip.start), clip.end) : within(still),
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
        still: within(result.still),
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
  language,
  model = defaultModel,
  product,
  reasoning = defaultReasoning,
  recording,
  seconds,
  useFallback = true,
}: DraftLessonFromRecordingParams) {
  const systemPrompt = fillDraftPrompt({ language, template: promptTemplate });

  const userPrompt = formatUntrustedInput({
    COMPANY: company,
    PRODUCT: product,
    SECONDS: seconds.toFixed(1),
  });

  const { provenance, result } = await runObjectTask({
    analytics,
    assertUsable: assertHasSteps,
    fallbackModels,
    file: {
      ...recording,
      providerOptions: { google: { videoMetadata: { fps: FRAMES_PER_SECOND } } },
    },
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
    data: toRecordedLesson({ answer: result.output, seconds }),
    provenance,
    systemPrompt,
    usage: result.usage,
    userPrompt,
  };
}
