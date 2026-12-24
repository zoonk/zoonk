import { z } from "zod";

/** More than anyone reads one text for. */
export const MOST_POINTS = 8;
export const MAX_CRITERION = 60;
export const MAX_DESCRIPTION = 300;

/** A point as a teacher gives it, before it's copied into the work with an id of its own. */
export const rubricPointSchema = z
  .strictObject({
    code: z.string().max(MAX_CRITERION).nullable(),
    criterion: z.string().trim().min(1).max(MAX_CRITERION),
    description: z.string().trim().max(MAX_DESCRIPTION),
  })
  .meta({ id: "RubricPoint" });

export type RubricPoint = z.infer<typeof rubricPointSchema>;
