import "server-only";
import { z } from "zod";
import { formatUntrustedInput } from "../../evaluate/untrusted-input";
import { type AiGenerationContext } from "../../provenance/ai-generation-event";
import { type Reasoning, taskServiceTier } from "../../provider-options";
import { runObjectTask } from "../_utils/run-object-task";
import promptTemplate from "./draft-lesson-from-page.prompt.md";
import {
  type DraftedLesson,
  type DraftedScreen,
  NoStepsFoundError,
  areaSchema,
  assertHasSteps,
  fillDraftPrompt,
  takeSteps,
  tidyHeading,
  tidyLine,
  tidyPress,
} from "./drafted-lesson";

/**
 * On three real tasks from two help pages, Opus and Terra passed every check, and Opus's lines said
 * what people wouldn't guess. Luna's rings missed their controls, and Haiku taught another task.
 */
const defaultModel = "anthropic/claude-opus-5.6";
const defaultReasoning: Reasoning = "low";
const fallbackModels = [{ model: "openai/gpt-6.1-terra", reasoning: "none" }] as const;

const schema = z.object({
  button: z.string(),
  result: z.object({ line: z.string(), picture: z.int(), shows: z.string() }),
  steps: z.array(
    z.object({
      line: z.string(),
      picture: z.int(),
      press: areaSchema.nullable(),
      shows: z.string(),
    }),
  ),
  title: z.string(),
});

type Answer = z.infer<typeof schema>;

/** `picture` is its place among the ones sent, from 0. */
type PageScreen = DraftedScreen & { picture: number };
export type PageLesson = DraftedLesson<PageScreen>;

export type DraftLessonFromPageParams = {
  company: string;
  /** The language the lesson is written in. */
  language: string;
  /** The page's words in order, with `[picture 1]` where its first picture sits. */
  page: string;
  pictures: readonly { data: Uint8Array; mediaType: string }[];
  product: string;
  /** What someone at the company says people will be able to do, or blank. */
  task: string;
  analytics?: AiGenerationContext;
  model?: string;
  reasoning?: Reasoning;
  useFallback?: boolean;
};

/** A step on a picture nobody sent has nothing to show. */
function toPageLesson({
  answer: { button, result, steps, title },
  pictures,
}: {
  answer: Answer;
  pictures: number;
}): PageLesson {
  const isSent = ({ picture }: { picture: number }) => picture >= 1 && picture <= pictures;

  const screens = [
    ...(isSent(result) ? [{ ...result, press: null }] : []),
    ...takeSteps(steps.filter((step) => isSent(step))),
  ];

  return {
    button: tidyHeading(button),
    screens: screens.map(({ line, picture, press, shows }) => ({
      line: tidyLine(line),
      picture: picture - 1,
      press: tidyPress(press),
      shows: tidyHeading(shows),
    })),
    title: tidyHeading(title),
  };
}

/** Throws `NoStepsFoundError` for a page whose pictures show no task. */
export async function draftLessonFromPage({
  analytics,
  company,
  language,
  model = defaultModel,
  page,
  pictures,
  product,
  reasoning = defaultReasoning,
  task,
  useFallback = true,
}: DraftLessonFromPageParams) {
  if (pictures.length === 0) {
    throw new NoStepsFoundError("The page has no pictures");
  }

  const systemPrompt = fillDraftPrompt({
    language,
    template: promptTemplate,
    variants: { task: task !== "" },
  });

  const userPrompt = formatUntrustedInput({
    COMPANY: company,
    PAGE: page,
    PRODUCT: product,
    ...(task && { TASK: task }),
  });

  const { provenance, result } = await runObjectTask({
    analytics,
    assertUsable: ({ steps }) =>
      assertHasSteps({
        steps: steps.filter(({ picture }) => picture >= 1 && picture <= pictures.length),
      }),
    fallbackModels,
    files: pictures.map((picture, index) => ({ ...picture, label: `[picture ${index + 1}]` })),
    model,
    reasoning,
    schema,
    serviceTier: taskServiceTier("draft-lesson-from-page"),
    systemPrompt,
    task: "draft-lesson-from-page",
    useFallback,
    userPrompt,
  });

  return {
    data: toPageLesson({ answer: result.output, pictures: pictures.length }),
    provenance,
    systemPrompt,
    usage: result.usage,
    userPrompt,
  };
}
