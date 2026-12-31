import { CEFR_LEVELS } from "@zoonk/utils/cefr";
import { z } from "zod";

const countSchema = z.int().nonnegative();

export const lessonShareSchema = z
  .object({
    done: countSchema.meta({ description: "Lessons studied or known" }),
    total: countSchema.meta({ description: "Without the skipped ones" }),
    value: z.number().min(0).max(1).meta({ description: "`done` of `total`" }),
  })
  .meta({ id: "LessonShare" });

export const goalNumberSchema = lessonShareSchema
  .extend({
    level: z
      .enum(CEFR_LEVELS)
      .nullable()
      .meta({
        description:
          "A language goal's: the level its plan is at, whose lessons alone are counted. Null for every other goal, and while the plan's lessons have no level",
      }),
  })
  .meta({ description: "How much of the goal's plan is done", id: "GoalNumber" });

export type LessonShare = z.infer<typeof lessonShareSchema>;
export type GoalNumber = z.infer<typeof goalNumberSchema>;
