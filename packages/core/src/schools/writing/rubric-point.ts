import { z } from "zod";
import { TOP_LEVEL } from "./writing-points";

/** More than anyone reads one text for. */
export const MOST_POINTS = 8;
export const MAX_CRITERION = 60;
export const MAX_DESCRIPTION = 300;

/** What each step under the top one looks like, from almost there to not there yet. */
export const stepsSchema = z
  .array(z.string().trim().min(1).max(MAX_DESCRIPTION))
  .length(TOP_LEVEL - 1)
  .nullable()
  .describe("Null when a teacher wrote only what doing it fully looks like");

/** A point as a teacher gives it, before it's copied into the work with an id of its own. */
export const rubricPointSchema = z
  .strictObject({
    code: z.string().max(MAX_CRITERION).nullable(),
    criterion: z.string().trim().min(1).max(MAX_CRITERION),
    description: z.string().trim().max(MAX_DESCRIPTION),
    key: z
      .string()
      .nullable()
      .default(null)
      .describe("Which of our ready points it is, in any text. Null for a teacher's own"),
    steps: stepsSchema,
  })
  .meta({ id: "RubricPoint" });

export type RubricPoint = z.infer<typeof rubricPointSchema>;
