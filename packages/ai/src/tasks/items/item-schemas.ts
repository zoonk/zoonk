import { aimForCharacters } from "@zoonk/utils/character-target";
import { z } from "zod";
import { imageRequestSchema } from "../images/image-request-schema";
import {
  VISUAL_FAMILIES,
  type VisualFamily,
  writtenVisualOf,
  writtenVisualSchema,
} from "../visuals/visual-schema";

/** Matches the `ItemFormat` database enum. */
const ITEM_FORMATS = [
  "multipleChoice",
  "trueFalse",
  "typed",
  "spoken",
  "essay",
  "matchPairs",
  "order",
  "numeric",
] as const;

export type ItemFormat = (typeof ITEM_FORMATS)[number];

const MIN_OPTIONS = 2;
/** USMLE and the PMP print up to 8 options and the solver letters them A to H, so code drops wrong ones past it. */
export const OPTION_LETTERS = ["A", "B", "C", "D", "E", "F", "G", "H"] as const;
export const MAX_OPTIONS = OPTION_LETTERS.length;
/** A match card's text is taken in at a glance in half a phone's width. */
export const MATCH_SIDE_TARGET = 24;
/** JEE Advanced asks numbers to 2 decimal places; no exam asks more than 4. */
const MAX_DECIMAL_PLACES = 4;

const essayRubricRowSchema = z.object({
  criterion: z.string(),
  description: z.string(),
  points: z.number().positive().nullable(),
});

const difficulty = z.enum(["easy", "medium", "hard"]);

/**
 * One, an exact number ("choose two", with exactly that many right) or every right one ("select
 * all that apply"). The exam's format sets it.
 */
export const optionSelectSchema = z.union([
  z.number().int().min(1).max(MAX_OPTIONS),
  z.literal("all"),
]);

export type OptionSelect = z.infer<typeof optionSelectSchema>;

/**
 * As the exam's answer box takes it: `number` is graded by its tolerance, `decimals` to `places`
 * decimal places, and `fraction` takes a fraction or a decimal (the SAT's).
 */
export const numericEntrySchema = z.object({
  kind: z.enum(["number", "integer", "decimals", "fraction"]),
  places: z.number().int().min(1).max(MAX_DECIMAL_PLACES).nullable(),
});

export type NumericEntry = z.infer<typeof numericEntrySchema>;

const visual = writtenVisualSchema.nullable();

/* oxlint-disable eslint/sort-keys -- Structured output follows schema property order: the situation and question come before the answers. */
const multipleChoiceSetup = {
  format: z.literal("multipleChoice"),
  difficulty,
  context: z.string().nullable(),
};

const multipleChoiceAsk = {
  question: z.string(),
  options: z
    .array(
      z.object({
        text: z.string(),
        isCorrect: z.boolean(),
        reason: z.string(),
        misconception: z.string().nullable(),
      }),
    )
    .min(MIN_OPTIONS),
  /**
   * For a set whose order means something (True, False, Not given). Every other question's options
   * are shuffled once when stored.
   */
  fixedOrder: z.boolean(),
};

const multipleChoiceItem = z.object({
  ...multipleChoiceSetup,
  visual,
  image: imageRequestSchema,
  ...multipleChoiceAsk,
});

const trueFalseSetup = {
  format: z.literal("trueFalse"),
  difficulty,
  context: z.string().nullable(),
};

const trueFalseAsk = {
  statement: z.string(),
  isTrue: z.boolean(),
  reason: z.string(),
  misconception: z.string().nullable(),
};

const trueFalseItem = z.object({
  ...trueFalseSetup,
  visual,
  image: imageRequestSchema,
  ...trueFalseAsk,
});

const openAnswerSetup = { difficulty, context: z.string().nullable() };

const openAnswerFields = {
  question: z.string(),
  keyPoints: z.array(z.string()).min(1),
  acceptedAnswers: z.array(z.string()),
  sampleAnswer: z.string(),
};

const typedSetup = { format: z.literal("typed"), ...openAnswerSetup };

const typedItem = z.object({
  ...typedSetup,
  visual,
  image: imageRequestSchema,
  ...openAnswerFields,
});

const spokenItem = z.object({
  format: z.literal("spoken"),
  ...openAnswerSetup,
  ...openAnswerFields,
});

const essayItem = z.object({
  format: z.literal("essay"),
  difficulty,
  context: z.string().nullable(),
  question: z.string(),
  rubric: z.array(essayRubricRowSchema).min(1),
  keyPoints: z.array(z.string()).min(1),
  sampleOutline: z.string(),
});

const matchSide = aimForCharacters(z.string(), MATCH_SIDE_TARGET);

const matchPairsItem = z.object({
  format: z.literal("matchPairs"),
  difficulty,
  question: z.string(),
  pairs: z.array(z.object({ left: matchSide, right: matchSide })).min(2),
  reason: z.string(),
});

const orderItem = z.object({
  format: z.literal("order"),
  difficulty,
  question: z.string(),
  steps: z.array(z.string()).min(2),
  reason: z.string(),
});

/**
 * Code recomputes the solution from the expression, and new values within each range give fresh
 * practice without new writing.
 */
const mathProblem = z.object({
  variables: z.array(
    z.object({
      name: z.string(),
      value: z.number(),
      min: z.number(),
      max: z.number(),
      step: z.number(),
      unit: z.string().nullable(),
    }),
  ),
  solution: z.string(),
  answer: z.number(),
  unit: z.string().nullable(),
  /** Same shape as activity checks, so numeric answers are graded one way everywhere. */
  tolerance: z.object({ kind: z.enum(["absolute", "relative"]), value: z.number() }),
  steps: z.array(z.object({ text: z.string(), expression: z.string().nullable() })),
  commonMistakes: z
    .array(z.object({ expression: z.string(), misconception: z.string(), reason: z.string() }))
    .min(1),
});

const numericItem = z.object({
  format: z.literal("numeric"),
  difficulty,
  context: z.string().nullable(),
  question: z.string(),
  math: mathProblem,
  /** For a question with more than one right answer ("one possible value of x"). */
  otherSolutions: z.array(z.string()),
});
/* oxlint-enable eslint/sort-keys */

/** One output schema per format keeps each call's structured output small and exact. */
export const GENERATED_ITEM_SCHEMAS = {
  essay: essayItem,
  matchPairs: matchPairsItem,
  multipleChoice: multipleChoiceItem,
  numeric: numericItem,
  order: orderItem,
  spoken: spokenItem,
  trueFalse: trueFalseItem,
  typed: typedItem,
} as const satisfies Record<ItemFormat, z.ZodType>;

export type GeneratedItem = z.infer<(typeof GENERATED_ITEM_SCHEMAS)[ItemFormat]>;
export type GeneratedMathProblem = z.infer<typeof mathProblem>;

/** The formats whose questions can show a chart, plot, map or timeline. */
const DRAWN_FORMATS = ["multipleChoice", "trueFalse", "typed"] as const;

export type DrawnFormat = (typeof DRAWN_FORMATS)[number];

export function isDrawnFormat(format: ItemFormat): format is DrawnFormat {
  return DRAWN_FORMATS.some((drawn) => drawn === format);
}

/**
 * A question that needs a drawing, written later by a call whose schema holds only that family:
 * a schema with every kind of drawing is too large for some providers to compile.
 */
export const drawingRequestSchema = z.object({
  kind: z.enum(VISUAL_FAMILIES),
  reading: z.string(),
});

export type DrawingRequest = z.infer<typeof drawingRequestSchema>;

/**
 * A first call's questions, written without a drawing. Its `drawings` list, a separate field the
 * writer fills before them, asks for the ones that need one: a list mixing questions and requests
 * led models to end it with an empty request.
 */
export const UNDRAWN_ITEM_SCHEMAS = {
  multipleChoice: multipleChoiceItem.omit({ visual: true }),
  trueFalse: trueFalseItem.omit({ visual: true }),
  typed: typedItem.omit({ visual: true }),
} as const satisfies Record<DrawnFormat, z.ZodType>;

export const drawingRequestsSchema = z.array(drawingRequestSchema);

/**
 * Questions shown with a drawing of one family: the drawing comes before the question, so it's
 * written first, and none shows a picture too.
 */
export function drawnItemSchemas({ data, family }: { data: boolean; family: VisualFamily }) {
  const drawing = writtenVisualOf({ data, family });

  return {
    multipleChoice: z.object({ ...multipleChoiceSetup, visual: drawing, ...multipleChoiceAsk }),
    trueFalse: z.object({ ...trueFalseSetup, visual: drawing, ...trueFalseAsk }),
    typed: z.object({ ...typedSetup, visual: drawing, ...openAnswerFields }),
  } as const satisfies Record<DrawnFormat, z.ZodType>;
}

type UndrawnItem = z.infer<(typeof UNDRAWN_ITEM_SCHEMAS)[DrawnFormat]>;

/**
 * A first call's questions, with no drawing, and the drawings it asked for. A request that says
 * nothing to read can't be written, so it's left out.
 */
export function readFirstCall({
  drawings,
  items,
}: {
  drawings: readonly DrawingRequest[];
  items: readonly UndrawnItem[];
}): { items: GeneratedItem[]; requests: DrawingRequest[] } {
  return {
    items: items.map((item) => ({ ...item, visual: null })),
    requests: drawings.filter((request) => request.reading.trim().length > 0),
  };
}

/** Requests of one family go to one call, in the order they were asked. */
export function groupDrawingRequests(
  requests: readonly DrawingRequest[],
): { family: VisualFamily; readings: string[] }[] {
  return VISUAL_FAMILIES.flatMap((family) => {
    const readings = requests
      .filter((request) => request.kind === family)
      .map((request) => request.reading);

    return readings.length > 0 ? [{ family, readings }] : [];
  });
}
