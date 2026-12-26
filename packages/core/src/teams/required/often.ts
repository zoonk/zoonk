import { z } from "zod";

/** `undecided`: it turns on which of the law's schedules is the company's, and nobody said. */
const oftenSchema = z.enum(["companysChoice", "notRead", "says", "silent", "undecided"]);

export const roundSchema = z.object({
  everyMonths: z.int().nullable(),
  /** Until the second time, where the law sets another number for it. */
  monthsAtFirst: z.int().nullable(),
  often: oftenSchema,
});
