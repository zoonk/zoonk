import { noSittingSchema, noticeDaySchema } from "@zoonk/core/exams/notice-date-schemas";
import { DAYS_PER_WEEK } from "@zoonk/utils/date";
import { z } from "zod";
import { planMockScheduleSchema } from "./plan-mock-schedule";
import { planWeekShapeSchema } from "./plan-week-shape";

const isoDateSchema = z.iso.date();

export const dailyTimesSchema = z
  .array(z.int().positive())
  .meta({
    description:
      "The daily times a learner can pick, in order, from the shortest a plan accepts to 8 hours, the longest a learner can set. The goal's own time (`schedule.dailyMinutes`) can fall between them, or above them for a time saved before that limit",
  });

export const planScheduleSchema = z.object({
  dailyMinutes: z.int(),
  dailyTimes: dailyTimesSchema,
  fullCourse: z
    .boolean()
    .meta({
      description:
        "The exam plan studies everything: what doesn't fit before the exam goes on after it (`setFullCourse`); the exam keeps its date. False for other goals, which study everything without a date",
    }),
  lightWeeks: z.array(z.object({ endDate: isoDateSchema, startDate: isoDateSchema })),
  mocks: planMockScheduleSchema,
  nextSitting: isoDateSchema
    .nullable()
    .meta({
      description:
        "For a plan that goes on after its exam (`fullCourse`), whose mocks there are for the exam's next sitting: that sitting's first day, when the notice lists it; null otherwise",
    }),
  noSitting: noSittingSchema,
  noticeDay: noticeDaySchema,
  shape: planWeekShapeSchema,
  studyDays: z.int().min(0).max(DAYS_PER_WEEK),
  targetDate: isoDateSchema.nullable(),
  targetDateEarlierNotice: z
    .boolean()
    .meta({
      description:
        "The exam's notice is an earlier edition's, since the edition of the learner's exam has none out yet, so the plan follows the earlier edition's subjects",
    }),
  targetDateEstimated: z
    .boolean()
    .meta({
      description:
        "The date is the likely day of an exam whose official days aren't out yet, estimated from its latest official days",
    }),
  targetDateNamedMonth: z
    .boolean()
    .meta({
      description:
        "The date is the start of the month the learner named, and stands for that month, not that day",
    }),
  weekdayMinutes: z.array(z.int()).meta({ description: "Sunday first; 0 for rest days" }),
});
