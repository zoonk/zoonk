import { aimForCharacters } from "@zoonk/utils/character-target";
import { z } from "zod";
import {
  choiceOptionSchema,
  choiceOptionsSchema,
  citationSchema,
  explanationSchema,
  idSchema,
  labelSchema,
  promptSchema,
} from "../steps/contract/content-schemas";

const EXPRESSION_TARGET = 300;
const CODE_TARGET = 2000;
const UNIT_TARGET = 16;
const SLUG_TARGET = 60;

/** A list's count the writer reads in the template's schema. Nothing rejects a list that runs over it. */
export function aimForItems(items: number): string {
  return `Aim for ${items} or fewer.`;
}

export const expressionSchema = aimForCharacters(z.string().min(1), EXPRESSION_TARGET);

export const identifierSchema = z.string().regex(/^[A-Z_a-z]\w*$/u);

export const unitSchema = aimForCharacters(z.string().min(1), UNIT_TARGET);
export const codeSchema = aimForCharacters(z.string().min(1), CODE_TARGET);

export const slugSchema = aimForCharacters(
  z.string().regex(/^[\da-z]+(?:-[\da-z]+)*$/u),
  SLUG_TARGET,
);

export const variableSchema = z
  .object({
    initial: z.number(),
    label: labelSchema,
    max: z.number(),
    min: z.number(),
    name: identifierSchema,
    step: z.number().positive(),
    unit: unitSchema.optional(),
  })
  .strict();

export const outputSchema = z
  .object({
    formula: expressionSchema,
    id: idSchema,
    label: labelSchema,
    unit: unitSchema.optional(),
  })
  .strict();

export const toleranceSchema = z
  .object({ kind: z.enum(["absolute", "relative"]), value: z.number().nonnegative() })
  .strict();

export const namedValueSchema = z
  .strictObject({ name: identifierSchema, value: z.number() })
  .meta({ id: "ActivityNamedValue" });

/** The confirmed table and cells an activity's values were drawn from, in the template's order. */
const activityDrawnFromSchema = z
  .object({ observations: z.array(z.string()), sourceHash: z.string(), table: z.string() })
  .strict()
  .meta({
    description:
      "The confirmed table and its cells the values were copied from, in the order the template lists its values",
    id: "ActivityDrawnFrom",
  });

/** Activities saved before tables existed name a `source` without `drawnFrom`. */
export const activityDataSchema = z
  .union([
    z.object({ isExample: z.literal(true) }).strict(),
    z.object({ drawnFrom: activityDrawnFromSchema.optional(), source: citationSchema }).strict(),
  ])
  .meta({ id: "ActivityData" });

export const writtenActivityDataSchema = z.union([
  z.object({ isExample: z.literal(true) }).strict(),
  z.object({ observations: z.array(z.string()).min(1), table: z.string() }).strict(),
]);

const MAX_HINTS = 3;
export const practiceSchema = z
  .strictObject({
    bridge: z.strictObject({
      text: explanationSchema.trim().min(1),
      title: labelSchema
        .trim()
        .min(1)
        .regex(/^[^\r\n]+$/u),
    }),
    hints: z
      .array(z.strictObject({ text: promptSchema.trim().min(1) }))
      .min(2)
      .max(MAX_HINTS),
  })
  .meta({ id: "ActivityPractice" });

const checkTargetShape = {
  inputs: z.array(namedValueSchema).optional(),
  output: idSchema.optional(),
};

const activityChoiceOptionSchema = choiceOptionSchema
  .extend({ value: z.number().optional() })
  .strict();

const choiceCheckSchema = z
  .object({
    ...checkTargetShape,
    kind: z.literal("choice"),
    options: choiceOptionsSchema(activityChoiceOptionSchema),
    question: promptSchema,
  })
  .strict();

const numericCheckSchema = z
  .object({
    ...checkTargetShape,
    answer: z.number(),
    explanation: explanationSchema,
    kind: z.literal("numeric"),
    question: promptSchema,
    tolerance: toleranceSchema,
    unit: unitSchema.optional(),
  })
  .strict();

const interactionCheckSchema = z
  .object({ explanation: explanationSchema, kind: z.literal("interaction") })
  .strict();

const exploreCheckSchema = z.strictObject({
  explanation: explanationSchema,
  kind: z.literal("explore"),
});

const sheetReadings = z.strictObject({
  amounts: z.array(namedValueSchema),
  derived: z.array(z.strictObject({ label: z.string(), value: z.number() })),
  kind: z.literal("sheet"),
  remainder: z.number(),
  total: z.number(),
  unit: z.string(),
});

const boardReadings = z.strictObject({
  day: z.int(),
  kind: z.literal("board"),
  limit: z.int(),
  progress: z
    .array(z.number())
    .describe("Fraction completed per card in queue order. Zero means waiting, one means done."),
  runs: z.array(
    z.strictObject({
      done: z.array(z.int()).describe("Zero-based indexes of finished cards in queue order."),
      limit: z.int(),
    }),
  ),
});
export const activityReadingsSchema = z
  .discriminatedUnion("kind", [sheetReadings, boardReadings])
  .meta({ id: "ActivityReadings" });
export type ActivityReadings = z.infer<typeof activityReadingsSchema>;

export const activityCheckSchema = z
  .discriminatedUnion("kind", [
    choiceCheckSchema,
    exploreCheckSchema,
    interactionCheckSchema,
    numericCheckSchema,
  ])
  .meta({ id: "ActivityCheck" });

export type ActivityCheck = z.infer<typeof activityCheckSchema>;
export type ActivityCheckKind = ActivityCheck["kind"];
export type ActivityVariable = z.infer<typeof variableSchema>;
export type ActivityOutput = z.infer<typeof outputSchema>;
export type ActivityTolerance = z.infer<typeof toleranceSchema>;
