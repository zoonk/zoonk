import { z } from "zod";
import { USAGE_PERIODS } from "../entitlements/contract";

const countSchema = z.number().int().nonnegative();

const heldStartSchema = z.object({
  limit: z.object({
    availableAt: z.iso.datetime().nullable(),
    limit: countSchema,
    period: z.enum(USAGE_PERIODS),
    resource: z.literal("lessonStart"),
    tier: z.enum(["free", "guest", "plus"]),
  }),
  status: z.literal("limitReached"),
});

export const studyNextHoldSchema = heldStartSchema
  .nullable()
  .meta({
    description:
      "The lesson-start cap holding a lesson the learner hasn't started: their lesson starts are used up. Null when nothing holds it, such as a lesson already started from the Library.",
    id: "StudyNextHold",
  });

export type HeldStart = z.infer<typeof heldStartSchema>;
