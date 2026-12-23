import { z } from "zod";

export const planItemFactsSchema = z.object({
  /** A closer's: the key of the lesson its block starts with, which names it once saved. */
  firstLessonKey: z.string().optional(),
  /** A lesson written for this one person that opens the plan and is in no course, so it stays first. */
  firstStop: z.literal(true).optional(),
  /** A stand-in's: how many of its skill's lessons come before this slice of them. */
  offset: z.int().nonnegative().optional(),
  subject: z.object({ area: z.string(), extra: z.boolean() }).optional(),
  unitCall: z.object({ minutes: z.int().positive() }).optional(),
});

export type PlanItemFacts = z.infer<typeof planItemFactsSchema>;

export function readPlanItemFacts(value: unknown): PlanItemFacts | null {
  const parsed = planItemFactsSchema.safeParse(value);
  return parsed.success ? parsed.data : null;
}
