import "server-only";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { getCompanyBill } from "../../billing/get-company-bill";
import { NUMBERS_DAYS, countLessonNumbers } from "../../numbers/_utils/lesson-numbers";
import { countWeeklyFinishes } from "../../numbers/_utils/weekly-learners";
import { countUnnamed, countViews } from "../../people/_utils/people-page";
import { defineCapability } from "../define-capability";

const YEAR_DAYS = 366;

const lessonNumbers = z.object({
  courseId: uuidSchema(),
  embedded: z
    .object({ finished: z.int(), opened: z.int(), wentOn: z.int() })
    .meta({
      description:
        "Of finished, opened and wentOn, how many were inside another page, where get_lesson's embed was pasted",
    }),
  finished: z.int(),
  id: uuidSchema(),
  opened: z.int().meta({ description: "Visits in which someone pressed something" }),
  screens: z
    .array(z.int())
    .meta({
      description: "Visits that got to each screen, in order: a drop is where people leave",
    }),
  title: z.string(),
  wentOn: z.int().meta({ description: "Visits that pressed the button into the product" }),
});

export const getNumbers = defineCapability({
  command: "numbers",
  description:
    "How the company's page is doing: how far visitors get in each lesson over the last days, how many lessons people finished in each of the last eight weeks, the newest last, and how many people follow it or learn with it. The company's own team isn't in a lesson's numbers, except where the lesson plays inside another page: nobody is known there, so the team's own plays count too.",
  effect: "read",
  input: z.strictObject({
    days: z
      .int()
      .min(1)
      .max(YEAR_DAYS)
      .default(NUMBERS_DAYS)
      .meta({ description: "How many days back `lessons` counts; 7 for this week" }),
  }),
  name: "get_numbers",
  output: z.object({
    lessons: z
      .array(lessonNumbers)
      .meta({ description: "Each lesson of the page, the most opened first. It names nobody" }),
    people: z.object({
      following: z.int(),
      named: z.int().meta({ description: "People who agreed the company sees them" }),
      preparingForJobs: z.int(),
      unnamed: z
        .int()
        .meta({ description: "People who learn or follow without that, guests included" }),
    }),
    weeks: z.array(
      z.object({
        finishedLessons: z
          .int()
          .meta({
            description: "Times a lesson was finished: on the page, for a job or by the team",
          }),
        startsOn: z.iso.date().meta({ description: "The first of its seven days" }),
      }),
    ),
  }),
  path: "/numbers",
  role: "member",
  run: async ({ organizationId, seesTeam }, { days }) => {
    const now = new Date();

    const [lessons, weeks, views, unnamed] = await Promise.all([
      countLessonNumbers({ days, now, organizationId }),
      countWeeklyFinishes({ now, organizationId, seesTeam }),
      countViews(organizationId),
      countUnnamed(organizationId),
    ]);

    return {
      data: {
        lessons: lessons.map(
          ({ courseId, embedded, finished, lessonId, opened, screens, title, wentOn }) => ({
            courseId,
            embedded,
            finished,
            id: lessonId,
            opened,
            screens: screens.map(({ reached }) => reached),
            title,
            wentOn,
          }),
        ),
        people: {
          following: views.following,
          named: views.everyone,
          preparingForJobs: views.jobs,
          unnamed,
        },
        weeks: weeks.map(({ finished, startsOn }) => ({ finishedLessons: finished, startsOn })),
      },
      status: "ok",
    };
  },
  summary: "How far people get in each lesson, and how many learn",
  title: "Numbers",
});

const cents = z.int().meta({ description: "US cents" });

export const getBill = defineCapability({
  command: "bill",
  description:
    "This month's bill so far, for an owner. Amounts are in US cents. A person changes the plan or the limit at links.billing in get_company.",
  effect: "read",
  input: z.strictObject({}),
  name: "get_bill",
  open: true,
  output: z.object({
    month: z
      .object({
        aiCents: cents,
        endsAt: z.iso.datetime(),
        finishedLessons: z.int(),
        lessonCents: cents,
        limitCents: cents.nullable(),
        limitReached: z.boolean(),
        newLessons: z.int(),
        startsAt: z.iso.datetime(),
        subscriptionCents: cents,
        totalCents: cents,
      })
      .nullable(),
    plan: z.enum(["none", "active", "canceling", "pastDue", "canceled"]),
  }),
  path: "/bill",
  role: "owner",
  run: async ({ organizationId }) => {
    const bill = await getCompanyBill({ organizationId });

    return bill.status === "ready"
      ? { data: { month: bill.month, plan: bill.plan.status }, status: "ok" }
      : { message: "The bill is for the company's owners.", status: "notFound" };
  },
  summary: "This month's bill so far",
  title: "Bill",
});
