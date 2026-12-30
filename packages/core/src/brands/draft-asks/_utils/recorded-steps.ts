import { z } from "zod";
import { pictureAreaSchema } from "../../../library/steps/contract/product-screen-schemas";

/** What the model found in a recording, as the ask keeps it until its pictures are cut. */
export const recordedStepsSchema = z.object({
  area: pictureAreaSchema.nullable(),
  button: z.string(),
  screens: z.array(
    z.object({
      clip: z.object({ end: z.number(), start: z.number() }).nullable(),
      line: z.string(),
      press: pictureAreaSchema.nullable(),
      shows: z.string(),
      still: z.number(),
    }),
  ),
  seconds: z.number(),
  title: z.string(),
});

export type RecordedSteps = z.infer<typeof recordedStepsSchema>;
