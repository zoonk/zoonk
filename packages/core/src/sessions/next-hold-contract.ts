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
      "The lesson-start cap holding the selected next block, or null when it is not held by that cap or there is no next block.",
    id: "StudyNextHold",
  });

export type HeldStart = z.infer<typeof heldStartSchema>;
