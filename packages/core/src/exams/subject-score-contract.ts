import { z } from "zod";
import { resultMinimumSchema } from "./mocks/mock-points-contract";

export const qualifyingPartsSchema = z
  .array(
    z
      .object({
        max: z.number().positive().nullable(),
        minimum: resultMinimumSchema.nullable(),
        name: z.string(),
      })
      .meta({ id: "QualifyingPart" }),
  )
  .optional()
  .describe(
    "For a subject tested only for qualification, the parts it must pass. Each minimum and maximum applies to the whole named part. A null minimum means no common threshold is stated.",
  );

export const scoreShareSchema = z
  .number()
  .min(0)
  .max(1)
  .nullable()
  .describe(
    "The subject's share of the final score, zero when it only qualifies and null when unknown",
  );

export type QualifyingPart = NonNullable<z.infer<typeof qualifyingPartsSchema>>[number];
