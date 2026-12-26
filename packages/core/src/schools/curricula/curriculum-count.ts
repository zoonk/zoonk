import { z } from "zod";

/** How many items one framework has for one subject in one grade. */
export const curriculumCountSchema = z.object({
  grade: z.string(),
  items: z.number(),
  subject: z.string(),
});
export type CurriculumCount = z.infer<typeof curriculumCountSchema>;
