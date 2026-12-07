import { ownLevelSchema } from "@zoonk/core/learner/placement/placement-contract";
import { type OwnLevelChange } from "@zoonk/core/plans/own-level-contract";
import { planChangeSchema } from "@zoonk/core/plans/plan-change-contract";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";

export const ownLevelChangeSchema = z
  .object({
    audienceChange: planChangeSchema
      .nullable()
      .meta({
        description:
          "The audience switch the request made, already applied (its effect's `audience` says from whom to whom): the lessons ahead are written again while the current ones stay playable. Null when the request sent no audience or the lessons already suit it",
      }),
    change: planChangeSchema
      .nullable()
      .meta({
        description:
          "Lower levels: the foundations added before the skills they prepare for, with an undo; null when the plan already starts from them",
      }),
    direction: z.enum(["higher", "lower", "same"]),
    level: ownLevelSchema
      .nullable()
      .meta({
        description:
          "The learner's level after the request; null when it set only the audience and the learner never said their level",
      }),
    testOuts: z
      .array(z.object({ chapterId: uuidSchema(), title: z.string() }))
      .meta({
        description:
          "Higher levels: chapters the new level covers, to test out of (GET /goals/{goalId}/chapters/{chapterId}/test-out); nothing is skipped until a test-out is passed",
      }),
  })
  .meta({ id: "OwnLevelChange" }) satisfies z.ZodType<OwnLevelChange>;

export const planChangeResultSchema = z
  .object({
    change: planChangeSchema
      .nullable()
      .meta({ description: "Null when the plan isn't built yet, or when nothing changed" }),
    date: z.iso
      .date()
      .nullable()
      .optional()
      .meta({
        description:
          "With `cantMove`, when no daily time up to 240 minutes fits more of the subjects the change focuses on: the earliest end date found that does, at the learner's daily time; null otherwise",
      }),
    minutes: z
      .int()
      .positive()
      .nullable()
      .optional()
      .meta({
        description:
          "With `cantMove`: the least daily time, in minutes and at most 240, at which the subjects the change focuses on get more lessons by the plan's date; null when no time up to 240 does, or for any other result",
      }),
    reason: z
      .enum(["alreadyIn", "cantMove"])
      .nullable()
      .optional()
      .meta({
        description:
          "Why the change changed nothing (`unchanged`): `alreadyIn` (the plan already holds what it asks: the exam strategy it adds, or every lesson of the subjects it focuses on) or `cantMove` (the subjects it focuses on already start as early as what they build on allows, and more of them doesn't fit)",
      }),
    status: z
      .enum(["applied", "proposed", "unchanged"])
      .meta({
        description:
          "Proposed changes wait for the learner's OK: they move more than a lesson. `unchanged`: the change wouldn't do what it asks (the plan already holds the exam strategy it adds, focusing on subjects would leave the plan as it is, or more or less of some subjects would do the opposite in the plan the learner sees), so nothing was saved",
      }),
  })
  .meta({ id: "PlanChangeResult" });
