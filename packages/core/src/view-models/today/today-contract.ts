import { z } from "zod";
import { goalNextSchema } from "../../stops/goal-next-contract";
import { goalDaySchema } from "../goal-day-contract";
import { TODAY_NOTICE_KINDS } from "./today-notice";

const countSchema = z.int().nonnegative();
const shareSchema = z.number().min(0).max(1);

export const todayViewSchema = goalDaySchema.extend({
  next: goalNextSchema,
  notice: z
    .enum(TODAY_NOTICE_KINDS)

    .nullable()
    .meta({ description: "The most pressing of the goal's notices; null when none applies" }),
  progress: z
    .discriminatedUnion("measure", [
      z.object({
        measure: z.literal("preparation").meta({ description: "An exam goal" }),
        value: shareSchema.meta({ description: "Preparation, from 0 to 1" }),
        weekGain: z
          .number()
          .meta({ description: "Preparation gained since Monday, the start of the week" }),
      }),
      z.object({
        lessons: z.object({
          done: countSchema.meta({ description: "Studied or known" }),
          total: countSchema,
        }),
        measure: z.literal("lessons").meta({ description: "Any goal that isn't an exam" }),
        value: shareSchema.meta({ description: "`lessons.done` of `lessons.total`" }),
      }),
    ])
    .nullable()
    .meta({ description: "The goal's measure. Null for a quick explanation" }),
});
