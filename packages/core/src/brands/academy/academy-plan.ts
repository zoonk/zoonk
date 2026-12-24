import { z } from "zod";

/** The lessons a course promises on its page, in order. Starting it writes exactly these. */
export const academyPlanSchema = z.array(
  z.object({
    /** What the company's product does in this lesson, and the passage it published that says so. */
    does: z
      .object({
        part: z.string(),
        quote: z.string(),
        /** The page or file that holds the passage. */
        sourceId: z.string(),
      })
      .nullable(),
    title: z.string(),
  }),
);

export type AcademyPlan = z.infer<typeof academyPlanSchema>;
