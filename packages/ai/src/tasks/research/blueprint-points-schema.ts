import { z } from "zod";
import { citedMany } from "./cited-passages";
import { questionFormatSchema } from "./extract-question-formats";

const pointsMinimumSchema = z.object({ unit: z.enum(["points", "percent"]), value: z.number() });

const markingRowSchema = z.object({
  ...citedMany,
  format: questionFormatSchema.shape.kind.nullable(),
  part: z.string().nullable(),
  points: z.number(),
  questions: z.number().int().nullable(),
  select: questionFormatSchema.shape.select,
  wrongPoints: z.number().nullable(),
});

const scoredPartSchema = z.object({
  ...citedMany,
  maxPoints: z.number().nullable(),
  minimum: pointsMinimumSchema.nullable(),
  name: z.string(),
  qualifying: z.boolean(),
  questions: z.number().int().nullable(),
});

const finalShareSchema = z.object({ ...citedMany, parts: z.array(z.string()), share: z.number() });

/**
 * `fromPercent` only where the notice publishes a linear conversion from the share of right
 * answers; null when it states no scale.
 */
const scaleSchema = z.object({
  fromPercent: z.object({ base: z.number(), perPercent: z.number() }).nullable(),
  max: z.number(),
  min: z.number(),
  name: z.string().nullable(),
  passScore: z.number().nullable(),
  step: z.number().nullable(),
  table: z
    .object({
      ...citedMany,
      rawMax: z.number().int(),
      scores: z.array(z.number()),
      year: z.number().int(),
    })
    .nullable(),
});

export const pointsScoringShape = {
  finalShares: z.array(finalShareSchema),
  marking: z.array(markingRowSchema),
  parts: z.array(scoredPartSchema),
  scale: scaleSchema.nullable(),
  totalMinimum: z.object({ ...citedMany, ...pointsMinimumSchema.shape }).nullable(),
};
