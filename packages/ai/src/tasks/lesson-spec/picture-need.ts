import "server-only";
import { decideBoolean } from "../../evaluate/decisions";
import { evaluateQuestions } from "../../evaluate/evaluate-questions";
import { type AiGenerationContext } from "../../provenance/ai-generation-event";
import instructions from "./picture-need.prompt.md";

/**
 * At this cutoff, Jev 1.16.0 was right more often in its eval than Gemini Decision 2, and than the
 * older Jev and Elephant at theirs, for less than any of them.
 */
const model = "typesafe-ai/jev-1.16.0";
const fallbackModel = "google/gemini-decision-2";

/**
 * Jev 1.16.0 gives lower odds than the older Jev, so its cutoff is lower. This one keeps some
 * decorative pictures, where a higher one drops more that teach, and losing one that teaches costs
 * the learner more. The fallback drops none here and keeps more decorative ones.
 */
const TEACHES_AT = 0.12;

export const pictureNeedClassifier = {
  question: {
    criteria: {
      false:
        "A template, table, chart or timeline would show it better (steps, causes, a changing value, amounts, data or dates); it shows the story or an everyday situation again with nothing to see; it repeats numbers or text, repeats the picture before or shows the result to work out; its main subject is something the words don't name; the words already say all it shows, or it shows something everyone knows.",
      true: "A learner who only read the words would have to see it to understand: how something looks, is built or is arranged, two things only seeing can compare, a setup they work from, a setup too complex for any template, a thing, place or structure nobody sees in daily life, or the learner answering by looking at it.",
    },
    instructions,
    type: "boolean",
  } as const,
  threshold: TEACHES_AT,
  toInput: ({
    lesson,
    picture,
    previousPicture,
    screen,
  }: {
    lesson: string;
    picture: string;
    previousPicture: string | null;
    screen: { brief: string; kind: string };
  }) => ({
    LESSON: lesson,
    PICTURE: picture,
    PREVIOUS_PICTURE: previousPicture ?? "none",
    SCREEN: `${screen.kind}: ${screen.brief}`,
  }),
};

type PictureNeedInput = Parameters<typeof pictureNeedClassifier.toInput>[0];

/** Throws when neither model answers, so the caller's workflow step retries it. */
export async function judgePicture({
  analytics,
  ...input
}: PictureNeedInput & { analytics?: AiGenerationContext }): Promise<boolean> {
  const run = await evaluateQuestions({
    analytics,
    fallbackModel,
    input: pictureNeedClassifier.toInput(input),
    keepInput: true,
    model,
    questions: { teaches: pictureNeedClassifier.question },
    task: "picture-need",
  });

  return decideBoolean({ probability: run.answers.teaches.probability, threshold: TEACHES_AT });
}
