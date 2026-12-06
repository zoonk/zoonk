import { z } from "zod";

const lessonAudienceSchema = z.enum(["general", "practitioner"]);

export const goalAudienceSchema = z
  .object({
    built: lessonAudienceSchema.meta({
      description:
        "Whom the goal's current lessons are written for: `practitioner` assumes the learner works in the goal's field, `general` doesn't",
    }),
    choice: lessonAudienceSchema
      .nullable()
      .meta({
        description:
          "The learner's own choice (POST /goals/{goalId}/plan/own-level with `audience`), which no later reading of their background overrides; null until they make one",
      }),
    rebuild: z
      .enum(["none", "preparing", "failed"])
      .meta({
        description:
          "The goal's curriculum rebuild, shared with a country change: `preparing` while new lessons are written (the current ones stay playable), `failed` when it stopped and can be retried",
      }),
    switching: lessonAudienceSchema
      .nullable()
      .meta({
        description:
          "The audience a rebuild is writing new lessons for; null when none is, or when the rebuild is for another reason",
      }),
  })
  .meta({ id: "GoalAudience" });

export type GoalAudience = z.infer<typeof goalAudienceSchema>;
