import { weekSchema } from "@zoonk/core/view-models/goal-day-contract";
import { todayViewSchema } from "@zoonk/core/view-models/today/today-contract";
import { DAYS_PER_WEEK } from "@zoonk/utils/date";
import { allowanceResponseSchema } from "./allowance";
import { examMomentSchema } from "./exams";
import { memoryInsightSchema } from "./memory";
import { uploadRequestSchema } from "./upload-request";

const examSchema = examMomentSchema
  .nullable()
  .meta({
    description: "An exam goal's day before, exam day and every day after it; null otherwise",
  });

const studyWeekSchema = weekSchema
  .extend({
    days: weekSchema.shape.days.element
      .meta({ id: "TodayWeekDay" })
      .array()
      .length(DAYS_PER_WEEK)
      .meta({ ...weekSchema.shape.days.meta() }),
  })
  .meta({ ...weekSchema.meta() });

/** What the API adds to core's `goalDaySchema`: the fields whose instants it serializes. */
export const goalDayResponseShape = {
  allowance: allowanceResponseSchema
    .nullable()
    .meta({ description: "What the learner's plan has left to use" }),
  exam: examSchema,
  uploadRequest: uploadRequestSchema
    .nullable()
    .meta({
      description:
        "The official document or class material research couldn't read, until the learner uploads or dismisses it; null when research needs nothing",
    }),
  week: studyWeekSchema,
};

export const todayResponseSchema = todayViewSchema
  .extend({
    ...goalDayResponseShape,
    insight: memoryInsightSchema
      .nullable()
      .meta({ deprecated: true, description: "Always null: apps built from v2.13.0 read it." }),
  })
  .meta({ id: "Today" });
