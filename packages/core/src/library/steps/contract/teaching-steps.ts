import { MAX_PICTURE_OPTIONS } from "@zoonk/ai/tasks/images/image-request-schema";
import { lessonVisualSchema } from "@zoonk/ai/tasks/visuals/visual-schema";
import { aimForCharacters } from "@zoonk/utils/character-target";
import { z } from "zod";
import { exploreActivitySchema } from "../../activities/explore-activity-schema";
import { drawnExplanationSchema, drawnOpeningSchema } from "../../drawings/drawn-contract";
import { MAX_HEARD_OPTIONS } from "./choice-limits";
import {
  choiceOptionSchema,
  choiceOptionsSchema,
  explanationSchema,
  idSchema,
  languageCodeSchema,
  optionTextSchema,
  pictureRequestSchema,
  promptSchema,
  richTextSchema,
  stepImageRequestSchema,
} from "./content-schemas";
import { grammarTipSchema } from "./grammar-tip-schema";
import {
  compareSchema,
  pictureAreaSchema,
  productActionSchema,
  productVideoSchema,
} from "./product-screen-schemas";

const MATH_TARGET = 300;

const mathSchema = aimForCharacters(z.string().min(1), MATH_TARGET);

const visualSchema = lessonVisualSchema.optional();

/**
 * On a lesson for children who don't read yet: a voice says the screen's text, each option when it's touched
 * and the reason after the check. `words` are the few the screen shows written, which nobody has to read.
 */
const heardSchema = z.object({ words: promptSchema.optional() }).strict();

const guessOptionSchema = z
  .object({
    id: idSchema,
    isCorrect: z.boolean(),
    picture: pictureRequestSchema.optional(),
    text: optionTextSchema,
  })
  .strict();

export const hookContentSchema = z.discriminatedUnion("variant", [
  z
    .object({
      image: stepImageRequestSchema.optional(),
      options: choiceOptionsSchema(guessOptionSchema),
      question: promptSchema,
      reveal: explanationSchema,
      variant: z.literal("guess"),
      visual: visualSchema,
    })
    .strict()
    .superRefine((content, context) => {
      const issue = pictureOptionsIssue(content);

      if (issue) {
        context.addIssue({ code: "custom", message: issue, path: ["options"] });
      }
    }),
  z
    .object({
      drawn: drawnOpeningSchema.optional(),
      image: stepImageRequestSchema.optional(),
      text: richTextSchema,
      variant: z.literal("text"),
      visual: visualSchema,
    })
    .strict(),
]);

/**
 * Where an explanation has room for a sentence from the learner's own life. `line` is the shared
 * one every learner reads until theirs is ready; with only `idea`, what the sentence is about,
 * nothing shows until then. A lesson taught on a drawing or a tool stores none: core gives its "what
 * it's for" one as the lesson is read (`getExampleLineSlot`).
 */
const exampleLineSlotSchema = z
  .object({ idea: explanationSchema.optional(), line: explanationSchema.optional() })
  .strict()
  .refine((slot) => Boolean(slot.idea ?? slot.line), { error: "Needs a line or an idea" });

/**
 * A language lesson's tip carries its steps in `tip`, which the players draw; `text` then lists the
 * same steps for readers that take text alone.
 */
export const explanationContentSchema = z
  .object({
    action: productActionSchema.optional(),
    compare: compareSchema.optional(),
    drawn: drawnExplanationSchema.optional(),
    exampleLineSlot: exampleLineSlotSchema.optional(),
    explore: exploreActivitySchema.optional(),
    frame: pictureAreaSchema
      .optional()
      .meta({ description: "The part of its picture the screen shows. Left out, all of it" }),
    heard: heardSchema.optional(),
    image: stepImageRequestSchema.optional(),
    ring: pictureAreaSchema
      .optional()
      .meta({ description: "What someone presses on the picture to go on" }),
    text: richTextSchema,
    tip: grammarTipSchema.optional(),
    title: promptSchema.optional(),
    video: productVideoSchema.optional(),
    visual: visualSchema,
  })
  .strict()
  .refine(({ frame, image, ring, video }) => image !== undefined || !(frame ?? ring ?? video), {
    error: "Needs a picture to frame, to ring a part of or to play from",
    path: ["image"],
  });

export const workedExampleContentSchema = z
  .object({
    image: stepImageRequestSchema.optional(),
    problem: richTextSchema,
    result: explanationSchema,
    steps: z
      .array(z.object({ math: mathSchema.optional(), text: explanationSchema }).strict())
      .min(2),
    title: promptSchema.optional(),
    visual: visualSchema,
  })
  .strict();

const questionBasisSchema = z
  .object({ position: z.number().int().min(0), quote: explanationSchema })
  .strict();

const checkOptionSchema = choiceOptionSchema
  .extend({ picture: pictureRequestSchema.optional() })
  .strict();

type PicturedOption = Pick<z.infer<typeof checkOptionSchema>, "picture" | "text">;

function pictureOptionsIssue(content: {
  heard?: unknown;
  image?: unknown;
  options: readonly PicturedOption[];
  visual?: unknown;
}): string | null {
  const pictured = content.options.filter((option) => option.picture).length;

  if (content.heard) {
    return heardOptionsIssue({ pictured, total: content.options.length });
  }

  if (pictured === 0) {
    return null;
  }

  if (pictured !== content.options.length) {
    return "Give every option a picture, or none";
  }

  if (pictured > MAX_PICTURE_OPTIONS) {
    return `A question shows at most ${String(MAX_PICTURE_OPTIONS)} pictures`;
  }

  return content.image || content.visual
    ? "A question whose options are pictures has no other picture or visual"
    : null;
}

/** Its answers are touched, never read, and what they say aloud is what somebody who can't see them hears. */
function heardOptionsIssue({ pictured, total }: { pictured: number; total: number }) {
  if (pictured !== total) {
    return "Every answer of a question that's heard is a picture";
  }

  return total > MAX_HEARD_OPTIONS
    ? `A question that's heard has at most ${String(MAX_HEARD_OPTIONS)} answers`
    : null;
}

function namesItself(option: PicturedOption): boolean {
  const name = option.text.trim().toLocaleLowerCase();
  return name.length > 2 && (option.picture?.alt.toLocaleLowerCase().includes(name) ?? false);
}

/**
 * In a guess nobody grades, a picture nobody described goes by its option's words, and one that's heard says its
 * own name when it's touched.
 */
function givenAwayIssue({
  heard,
  options,
}: {
  heard?: unknown;
  options: readonly PicturedOption[];
}): string | null {
  return !heard && options.some((option) => namesItself(option))
    ? "A picture's description says what it looks like without naming the option"
    : null;
}

function numberedOptionsIssue(content: {
  image?: { parts?: readonly string[] };
  options: readonly PicturedOption[];
}): string | null {
  const count = content.image?.parts?.length;

  if (!count) {
    return null;
  }

  const marksNothing = content.options.some((option) => {
    const number = Number(option.text);
    return Number.isInteger(number) && (number < 1 || number > count);
  });

  return marksNothing
    ? `The picture numbers ${String(count)} parts, so a number option is one of 1 to ${String(count)}`
    : null;
}

export const checkContentSchema = z
  .object({
    basis: questionBasisSchema.nullable(),
    context: richTextSchema.optional(),
    heard: heardSchema.optional(),
    image: stepImageRequestSchema.optional(),
    options: choiceOptionsSchema(checkOptionSchema),
    question: promptSchema,
    visual: visualSchema,
  })
  .strict()
  .superRefine((content, context) => {
    for (const issue of [
      pictureOptionsIssue(content),
      givenAwayIssue(content),
      numberedOptionsIssue(content),
    ]) {
      if (issue) {
        context.addIssue({ code: "custom", message: issue, path: ["options"] });
      }
    }
  });

export const typedAnswerContentSchema = z
  .object({
    acceptedAnswers: z.array(optionTextSchema).optional(),
    basis: questionBasisSchema.nullable(),
    context: richTextSchema.optional(),
    keyPoints: z.array(explanationSchema).min(1),
    question: promptSchema,
    reason: explanationSchema
      .optional()
      .meta({ description: "Why it's the answer, when nobody has to write that too" }),
    sampleAnswer: richTextSchema,
    visual: visualSchema,
  })
  .strict();

export const spokenAnswerContentSchema = z
  .object({
    /**
     * Whether the line stays in view while it's said, decided when the lesson is written: a
     * course's first lesson only repeats. Lessons written before it was decided have none.
     */
    inView: z.boolean().optional(),
    language: languageCodeSchema,
    prompt: promptSchema,
    romanization: optionTextSchema.optional(),
    targetText: optionTextSchema,
    translation: optionTextSchema.optional(),
  })
  .strict();

export const summaryContentSchema = z
  .object({ ideas: z.array(z.object({ text: explanationSchema }).strict()).min(1) })
  .strict();
