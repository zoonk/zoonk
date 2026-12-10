import { MAX_PICTURE_OPTIONS } from "@zoonk/ai/tasks/images/image-request-schema";
import { lessonVisualSchema } from "@zoonk/ai/tasks/visuals/visual-schema";
import { aimForCharacters } from "@zoonk/utils/character-target";
import { z } from "zod";
import { exploreActivitySchema } from "../../activities/activity-templates";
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

const MATH_TARGET = 300;

const mathSchema = aimForCharacters(z.string().min(1), MATH_TARGET);

const visualSchema = lessonVisualSchema.optional();

export const hookContentSchema = z.discriminatedUnion("variant", [
  z
    .object({
      image: stepImageRequestSchema.optional(),
      options: choiceOptionsSchema(
        z.object({ id: idSchema, isCorrect: z.boolean(), text: optionTextSchema }).strict(),
      ),
      question: promptSchema,
      reveal: explanationSchema,
      variant: z.literal("guess"),
      visual: visualSchema,
    })
    .strict(),
  z
    .object({
      image: stepImageRequestSchema.optional(),
      text: richTextSchema,
      variant: z.literal("text"),
      visual: visualSchema,
    })
    .strict(),
]);

/**
 * Where an explanation shows its idea in daily life. `line` is the shared sentence every learner
 * reads unless one from their own life is ready. Lessons written before it have only `idea`, a hint
 * for the personal line that no learner reads.
 */
const exampleLineSlotSchema = z
  .object({ idea: explanationSchema.optional(), line: explanationSchema.optional() })
  .strict()
  .refine((slot) => Boolean(slot.idea ?? slot.line), { error: "Needs a line or an idea" });

/**
 * One step of a language lesson's grammar tip: its one point in the learner's language over a
 * sentence in the tip's `language` that shows it. The sentence comes in `parts`, the pattern's
 * marked, so every player draws the same underline without searching for it. On the step about a
 * mistake, `mistake` is the wrong sentence learners say instead.
 */
const grammarTipStepSchema = z
  .object({
    mistake: z.string().min(1).optional(),
    parts: z
      .array(z.object({ mark: z.literal(true).optional(), text: z.string().min(1) }).strict())
      .min(1),
    romanization: z.string().min(1).optional(),
    text: explanationSchema,
    translation: z.string().min(1).optional(),
  })
  .strict();

export const grammarTipSchema = z
  .object({ language: languageCodeSchema, steps: z.array(grammarTipStepSchema).min(1) })
  .strict();

export type GrammarTip = z.infer<typeof grammarTipSchema>;

/**
 * A language lesson's tip carries its steps in `tip`, which the players draw; `text` then lists the
 * same steps for readers that take text alone.
 */
export const explanationContentSchema = z
  .object({
    exampleLineSlot: exampleLineSlotSchema.optional(),
    explore: exploreActivitySchema.optional(),
    image: stepImageRequestSchema.optional(),
    text: richTextSchema,
    tip: grammarTipSchema.optional(),
    title: promptSchema.optional(),
    visual: visualSchema,
  })
  .strict();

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

type CheckOption = z.infer<typeof checkOptionSchema>;

function pictureOptionsIssue(content: {
  image?: unknown;
  options: readonly CheckOption[];
  visual?: unknown;
}): string | null {
  const pictured = content.options.filter((option) => option.picture).length;

  if (pictured === 0) {
    return null;
  }

  if (pictured !== content.options.length) {
    return "Give every option a picture, or none";
  }

  if (pictured > MAX_PICTURE_OPTIONS) {
    return `A question shows at most ${String(MAX_PICTURE_OPTIONS)} pictures`;
  }

  if (content.options.some((option) => namesItself(option))) {
    return "A picture's description says what it looks like without naming the option";
  }

  return content.image || content.visual
    ? "A question whose options are pictures has no other picture or visual"
    : null;
}

function namesItself(option: CheckOption): boolean {
  const name = option.text.trim().toLocaleLowerCase();
  return name.length > 2 && (option.picture?.alt.toLocaleLowerCase().includes(name) ?? false);
}

function numberedOptionsIssue(content: {
  image?: { parts?: readonly string[] };
  options: readonly CheckOption[];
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
    image: stepImageRequestSchema.optional(),
    options: choiceOptionsSchema(checkOptionSchema),
    question: promptSchema,
    visual: visualSchema,
  })
  .strict()
  .superRefine((content, context) => {
    for (const issue of [pictureOptionsIssue(content), numberedOptionsIssue(content)]) {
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
    sampleAnswer: richTextSchema,
    visual: visualSchema,
  })
  .strict();

export const spokenAnswerContentSchema = z
  .object({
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
