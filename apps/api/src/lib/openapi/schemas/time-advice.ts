import { LANGUAGE_AIMS } from "@zoonk/core/language/aims/language-aims";
import { MINUTES_PER_DAY, MIN_DAILY_MINUTES } from "@zoonk/core/plans/daily-minutes";
import { DAYS_PER_WEEK } from "@zoonk/utils/date";
import { z } from "zod";

/** Weekdays as plans count them: Sunday is 0, Saturday 6. */
const LAST_WEEKDAY = 6;

const previewMinutesSchema = z.int().min(MIN_DAILY_MINUTES).max(MINUTES_PER_DAY);

export const planTimeToCoverInputSchema = z
  .object({
    studyDays: z
      .array(z.int().min(0).max(LAST_WEEKDAY))
      .min(1)
      .max(DAYS_PER_WEEK)
      .optional()
      .meta({
        description:
          "The weekdays the learner would study, Sunday first (0), such as [1, 2, 3, 4, 5] for Monday to Friday; the plan's own days when absent. A week asked about is onboarding's time question: every time in and out is then the time a day the goals typed together share, as `POST /goals/{goalId}/onboarding/answers` takes and splits it (the goal's own time when it was typed alone); without studyDays, the goal's own time",
      }),
    weekendMinutes: previewMinutesSchema
      .optional()
      .meta({
        description:
          "The weekend's own time, when Saturday and Sunday get a time apart from the weekdays'. The time found is the weekdays' time with it",
      }),
  })
  .meta({ id: "PlanTimeToCoverInput" });

export const planTimeAdviceInputSchema = planTimeToCoverInputSchema
  .extend({
    aim: z
      .enum(LANGUAGE_AIMS)
      .optional()
      .meta({
        description:
          "Language goals only, ignored for others: the aim to answer for, as the plan change `setAim` would set it; the goal's own when absent. The time question asks once per aim in `languageAim.choices` to date each choice as picking it would",
      }),
    dailyMinutes: previewMinutesSchema
      .optional()
      .meta({
        description:
          "The time a day asked about, as studyDays says; the goal's own when absent. With studyDays, the plan answers for this goal's share of it",
      }),
    fullCourse: z.boolean().optional(),
  })
  .meta({ id: "PlanTimeAdviceInput" });
