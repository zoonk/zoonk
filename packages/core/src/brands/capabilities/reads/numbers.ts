import "server-only";
import { prisma, sql } from "@zoonk/db";
import { MS_PER_WEEK } from "@zoonk/utils/date";
import { z } from "zod";
import { getCompanyBill } from "../../billing/get-company-bill";
import { finishedWithSql } from "../_utils/learning";
import { defineCapability } from "../define-capability";

const DEFAULT_WEEKS = 8;
const MAX_WEEKS = 52;

export const getNumbers = defineCapability({
  command: "numbers",
  description:
    "How the company's page is doing: people who finished a lesson and lessons finished in each of the last weeks, oldest first, and totals. Weeks start on Monday, and a week with nothing isn't listed.",
  effect: "read",
  input: z.strictObject({ weeks: z.int().min(1).max(MAX_WEEKS).default(DEFAULT_WEEKS) }),
  name: "get_numbers",
  output: z.object({
    followers: z.int(),
    people: z.int().meta({ description: "Everyone who started a plan, named or not" }),
    problemsWithoutCourse: z.int(),
    weeks: z.array(z.object({ finishedLessons: z.int(), people: z.int(), startsOn: z.iso.date() })),
  }),
  path: "/numbers",
  role: "member",
  run: async ({ organizationId }, { weeks }) => {
    const since = new Date(Date.now() - (weeks - 1) * MS_PER_WEEK);

    const [byWeek, starters, followers, problemsWithoutCourse] = await Promise.all([
      prisma.$queryRaw<{ finishedLessons: number; people: number; startsOn: string }[]>(sql`
        SELECT to_char(date_trunc('week', event.local_date), 'YYYY-MM-DD') AS "startsOn",
          count(*)::int AS "finishedLessons", count(DISTINCT event.user_id)::int AS people
        FROM ${finishedWithSql(organizationId)} AND event.local_date >= date_trunc('week', ${since}::timestamptz)::date
        GROUP BY 1 ORDER BY 1`),
      prisma.goal.findMany({
        distinct: ["userId"],
        select: { userId: true },
        where: { organizationId },
      }),
      prisma.brandPerson.count({ where: { followedAt: { not: null }, organizationId } }),
      prisma.brandProblem.count({
        where: {
          OR: [{ courseId: null }, { course: { archivedAt: { not: null } } }],
          organizationId,
        },
      }),
    ]);

    return {
      data: { followers, people: starters.length, problemsWithoutCourse, weeks: byWeek },
      status: "ok",
    };
  },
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
  title: "Bill",
});
