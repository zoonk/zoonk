import { z } from "zod";
import { planReviewStateSchema } from "./class-state";

const spokenSchema = z.object({ at: z.iso.datetime(), byId: z.string(), text: z.string() });

/** `ClassSession.review`: what whoever reads the plans said, in a school that reads them before class. */
const reviewSchema = z.object({
  /** What was on the page when it was read, so a later change says so. */
  read: z.object({ planId: z.string().nullable(), revision: z.int() }).nullable(),
  sentAt: z.iso.datetime(),
  state: planReviewStateSchema,
  words: z.array(spokenSchema),
});
export type PlanReview = z.infer<typeof reviewSchema>;

export function readReview(stored: unknown): PlanReview | null {
  return stored === null ? null : reviewSchema.parse(stored);
}
