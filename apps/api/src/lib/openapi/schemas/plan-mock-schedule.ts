import { weekdayNumberSchema } from "@zoonk/core/goals/goal-view-schema";
import { z } from "zod";

export const planMockScheduleSchema = z
  .object({
    count: z.int().min(1).meta({ description: "Mock exams still to take" }),
    everyWeeks: z
      .int()
      .min(1)
      .nullable()
      .meta({
        description:
          "Weeks from each mock to the next, when every gap is the same; null when they differ or there is one",
      }),
    nextDate: z.iso.date(),
    weekday: weekdayNumberSchema
      .nullable()
      .meta({
        description:
          "The weekday every mock ahead falls on (Sunday 0); null when they fall on different days or there is one",
      }),
  })
  .nullable()
  .meta({
    description:
      "When an exam plan's mock exams still to take fall, from their planned days: the pattern they keep (a weekday, the weeks between them) where they keep one, and the next date. Mocks go on the week's last study day, so study days move them. Null without one ahead",
    id: "PlanMockSchedule",
  });
