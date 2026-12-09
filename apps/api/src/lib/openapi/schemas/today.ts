import { todayViewSchema, weekSchema } from "@zoonk/core/view-models/today/today-contract";
import { DAYS_PER_WEEK } from "@zoonk/utils/date";
import { allowanceResponseSchema } from "./allowance";
import { examMomentSchema } from "./exams";
import { memoryInsightSchema } from "./memory";
import { suggestedGoalSchema } from "./suggested-goals";
import { uploadRequestSchema } from "./upload-request";

const examSchema = examMomentSchema
  .nullable()
  .meta({
    description:
      'An exam goal\'s final stretch, day before, exam day or "How did it go?"; null otherwise',
  });

const todaySuggestedGoalSchema = suggestedGoalSchema
  .nullable()
  .meta({
    description:
      "A course the learner was taking before goals existed, offered as another goal to plan until it's answered",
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

/** Today read from what comes next in the goal. */
export const todayResponseSchema = todayViewSchema
  .extend({
    allowance: allowanceResponseSchema
      .nullable()
      .meta({ description: "What the learner's plan has left to use" }),
    exam: examSchema,
    insight: memoryInsightSchema
      .nullable()
      .meta({ description: "At most one insight from recent study, until it's answered" }),
    suggestedGoal: todaySuggestedGoalSchema,
    uploadRequest: uploadRequestSchema
      .nullable()
      .meta({
        description:
          "The official document or class material research couldn't read, until the learner uploads or dismisses it; null when research needs nothing",
      }),
    week: studyWeekSchema,
  })
  .meta({ id: "Today" });
