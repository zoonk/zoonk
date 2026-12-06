import { z } from "zod";
import { answerTimeZoneSchema } from "../learner/contract";
import { ownLevelSchema } from "../learner/placement/placement-contract";
import { type PlanChangeView } from "./plan-view-contract";

export const OWN_LEVEL_SOURCE = "ownLevel";

export const ownLevelChangeInputSchema = z
  .object({
    audience: z
      .enum(["general", "practitioner"])
      .optional()
      .meta({
        description:
          "Whom the goal's lessons are written for: `practitioner` assumes the learner works in the goal's field, `general` doesn't. It's the learner's own choice, which no later reading of their background overrides; a new audience writes the lessons ahead again while the current ones stay playable, and finished lessons stay done",
      }),
    level: ownLevelSchema.optional(),
    timeZone: answerTimeZoneSchema,
  })
  .strict()
  .refine((input) => input.level !== undefined || input.audience !== undefined, {
    error: "Send a level, an audience or both",
  })
  .meta({ id: "OwnLevelChangeInput" });

export type OwnLevelChangeInput = z.infer<typeof ownLevelChangeInputSchema>;

export type OwnLevelTestOut = { chapterId: string; title: string };

export type OwnLevelChange = {
  /** The audience switch the request made; null when it sent none or the lessons already suit it. */
  audienceChange: PlanChangeView | null;
  change: PlanChangeView | null;
  direction: "higher" | "lower" | "same";
  /** Null when the request set only the audience and the learner never said their level. */
  level: z.infer<typeof ownLevelSchema> | null;
  testOuts: OwnLevelTestOut[];
};

export type OwnLevelChangeResult =
  | { ownLevel: OwnLevelChange; status: "ready" }
  | { status: "notFound" | "unauthorized" };
