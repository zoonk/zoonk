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

const lessonOneHeldSchema = heldStartSchema.extend({
  playsReady: z
    .boolean()
    .meta({
      description:
        "Whether they can still start a lesson that's already written: a guest can when only their one new lesson, or the day's AI budget for guests, is used up",
    }),
});

export const lessonOneHoldSchema = lessonOneHeldSchema
  .nullable()
  .meta({
    description:
      "The cap holding lesson 1 before the learner starts it, known before the lesson is. For a guest it also covers a lesson nobody has written that they can't have written: their one new lesson is used (`limit` 1), or the day's AI budget for guests is spent (`period` `day`). Null once it's theirs to start and once the plan was shown",
    id: "LessonOneHold",
  });

export type LessonOneHeld = z.infer<typeof lessonOneHeldSchema>;
