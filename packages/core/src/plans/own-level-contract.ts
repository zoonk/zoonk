import { z } from "zod";
import { answerTimeZoneSchema } from "../learner/contract";
import { ownLevelSchema } from "../learner/placement/placement-contract";
import { type PlanChangeView } from "./plan-view-contract";

export const ownLevelChangeInputSchema = z
  .object({
    audience: z
      .enum(["general", "practitioner"])
      .optional()
      .meta({
        description:
          "Whom the goal's lessons are written for: `practitioner` assumes the learner works in the goal's field, `general` doesn't. It's the learner's own choice, which no later reading of their background overrides; a new audience writes the lessons ahead again while the current ones stay playable, and finished lessons stay done",
      }),
    level: ownLevelSchema
      .optional()
      .meta({ deprecated: true, description: "Changes nothing: apps built from v2.13.0 know it." }),
    timeZone: answerTimeZoneSchema,
  })
  .strict()
  .refine((input) => input.audience !== undefined, { error: "Send an audience" })
  .meta({ id: "OwnLevelChangeInput" });

export type OwnLevelChangeInput = z.infer<typeof ownLevelChangeInputSchema>;

export type OwnLevelChange = {
  /** The audience switch the request made; null when the lessons already suit it. */
  audienceChange: PlanChangeView | null;
  change: PlanChangeView | null;
  direction: "higher" | "lower" | "same";
  /** Null when the learner never said their level. */
  level: z.infer<typeof ownLevelSchema> | null;
  testOuts: { chapterId: string; title: string }[];
};

export type OwnLevelChangeResult =
  | { ownLevel: OwnLevelChange; status: "ready" }
  | { status: "notFound" | "unauthorized" };
