import { removeAccents } from "@zoonk/utils/string";
import { z } from "zod";
import {
  MAX_STEP_ID_LENGTH,
  idSchema,
  labelSchema,
  optionTextSchema,
  uniqueIdsSchema,
} from "./content-schemas";

export const MAX_TURNS = 24;
export const MAX_INPUTS = 2;
export const MAX_OPS = 12;
export const MIN_MOVES = 2;
export const MAX_MOVES = 4;
const MAX_EXPRESSION_LENGTH = 200;
const MAX_PENDING = 6;
const MAX_RECORD_COUNT = 60;
const MAX_CURRENCY_DIGITS = 3;
const MAX_DECIMALS = 6;
const MAX_SYMBOL_LENGTH = 12;

export const situationNameSchema = z
  .string()
  .regex(/^[A-Za-z_][A-Za-z0-9_]{0,39}$/u)
  .describe("An identifier (letters, digits, underscore) that expressions read by this name");

const expressionSchema = z
  .string()
  .min(1)
  .max(MAX_EXPRESSION_LENGTH)
  .describe(
    "A formula over quantity, fact and input names and `turn`, e.g. `free - 8000` or `min(reserve, -month)`",
  );

export const unitSchema = z
  .discriminatedUnion("kind", [
    z
      .object({
        currency: z.string().regex(/^[A-Z]{3}$/u),
        kind: z.literal("money"),
        minorDigits: z.int().min(0).max(MAX_CURRENCY_DIGITS),
      })
      .strict()
      .describe("Money in whole minor units (cents): R$ 30 is 3000 with minorDigits 2"),
    z
      .object({ kind: z.literal("count") })
      .strict()
      .describe("Whole things"),
    z
      .object({
        decimals: z.int().min(0).max(MAX_DECIMALS),
        kind: z.literal("measure"),
        symbol: z
          .string()
          .max(MAX_SYMBOL_LENGTH)
          .describe(
            "Written after the number and the same for one and many (eV, km, °C); empty for a plain number, never a word like units",
          ),
      })
      .strict()
      .describe("A real measurement, compared only by a margin, never for equality"),
  ])
  .describe("How a value is stored, rounded and shown");

const steppedRangeSchema = z
  .object({ max: z.number(), min: z.number(), step: z.number().positive() })
  .strict();

export const quantitySchema = z
  .object({
    carry: steppedRangeSchema
      .optional()
      .describe(
        "Set when the value crosses lessons in the learner's world: the stepped range it may arrive with",
      ),
    id: situationNameSchema,
    label: labelSchema,
    max: z.number(),
    min: z.number().describe("The floor: no run may take the value below it"),
    start: z.number(),
    unit: unitSchema,
  })
  .strict();

export const factSchema = z
  .object({
    id: situationNameSchema,
    label: labelSchema,
    unit: unitSchema,
    value: z
      .union([z.number(), z.array(z.number()).min(1).max(MAX_TURNS)])
      .describe("One value, or one per turn; expressions read the current turn's"),
  })
  .strict();

const recordCountSchema = z.int().min(1).max(MAX_RECORD_COUNT);

export const recordSchema = z
  .object({
    carry: z
      .object({ amount: steppedRangeSchema, maxRemaining: recordCountSchema })
      .strict()
      .optional()
      .describe(
        "Set when a running record crosses lessons in the learner's world: the stepped amounts and the most turns still to run it may arrive with",
      ),
    id: idSchema,
    label: labelSchema.describe("What one pending record is, e.g. Parcela"),
    maxCount: recordCountSchema,
    maxPending: z.int().min(1).max(MAX_PENDING),
    start: z
      .object({ amount: z.number(), count: recordCountSchema, remaining: recordCountSchema })
      .strict()
      .optional()
      .describe("One record already running when the situation starts without a world"),
    target: situationNameSchema.describe("The quantity each turn's amount is added to"),
  })
  .strict();

type ComparisonOp = "eq" | "gt" | "gte" | "lt" | "lte";

export type SituationPredicate =
  | { left: string; op: ComparisonOp; right: string }
  | { of: SituationPredicate[]; op: "all" | "any" };

const comparisonSchema = z
  .object({
    left: expressionSchema,
    op: z.enum(["lt", "lte", "eq", "gte", "gt"]),
    right: expressionSchema,
  })
  .strict();

export const situationPredicateSchema: z.ZodType<SituationPredicate> = z
  .lazy(() =>
    z.union([
      comparisonSchema,
      z
        .object({ of: z.array(situationPredicateSchema).min(1), op: z.enum(["all", "any"]) })
        .strict(),
    ]),
  )
  .meta({ id: "SituationPredicate" });

const when = { when: situationPredicateSchema.optional() };

export const operationSchema = z.discriminatedUnion("op", [
  z
    .object({
      op: z.literal("set"),
      quantity: situationNameSchema,
      value: expressionSchema,
      ...when,
    })
    .strict(),
  z
    .object({
      amount: expressionSchema,
      op: z.literal("add"),
      quantity: situationNameSchema,
      ...when,
    })
    .strict(),
  z
    .object({
      amount: expressionSchema,
      from: situationNameSchema,
      op: z.literal("transfer"),
      to: situationNameSchema,
      ...when,
    })
    .strict(),
  z
    .object({
      amount: expressionSchema.describe(
        "Added to the record's target every turn, negative to take",
      ),
      count: expressionSchema.describe("How many turns it runs, this one included"),
      op: z.literal("schedule"),
      record: idSchema,
      ...when,
    })
    .strict(),
  z.object({ fact: situationNameSchema, op: z.literal("reveal"), ...when }).strict(),
  z.object({ beat: idSchema, op: z.literal("goto"), ...when }).strict(),
  z
    .object({ op: z.literal("end"), outcome: idSchema, ...when })
    .strict()
    .describe("Plays no more beats: the run ends with this outcome once the turn closes"),
]);

export type SituationOperation = z.output<typeof operationSchema>;

export const inputSchema = z
  .object({
    id: situationNameSchema,
    inRun: z
      .boolean()
      .describe(
        "False keeps the default in the first run; the way back lets the learner change it",
      ),
    label: labelSchema,
    max: z.number(),
    min: z.number(),
    start: z.number(),
    step: z.number().positive(),
    unit: unitSchema,
  })
  .strict();

export const moveSchema = z
  .object({
    decision: labelSchema
      .optional()
      .describe("How the world home names this choice among past decisions, e.g. Máquina em 6x"),
    id: idSchema,
    inputs: uniqueIdsSchema(inputSchema, { max: MAX_INPUTS, min: 0 }),
    label: optionTextSchema.describe(
      `${optionTextSchema.description} What the move is, with an amount only when it's the move's own (Blue lamp, 2.6 eV photons), never one a fact sets or one measured against a fact (half the gap): a plan twist shows this label on its own facts.`,
    ),
    ops: z.array(operationSchema).max(MAX_OPS),
  })
  .strict();

/** "Minha casa" → "minhaCasa": one world per title in a goal, so a written id can't merge two. */
export function worldIdFromTitle(title: string): string {
  const words = removeAccents(title)
    .toLowerCase()
    .split(/[^\p{L}\p{N}]+/u)
    .filter(Boolean);

  const id = words
    .map((word, index) => (index === 0 ? word : `${word[0]?.toUpperCase()}${word.slice(1)}`))
    .join("")
    .slice(0, MAX_STEP_ID_LENGTH);

  return id || "world";
}

export const worldSchema = z
  .object({
    title: labelSchema.describe(
      "The world's name; the chapter's situations with the same title carry into one world",
    ),
  })
  .transform(({ title }) => ({ id: worldIdFromTitle(title), title }))
  .pipe(z.object({ id: idSchema, title: labelSchema }).strict());
