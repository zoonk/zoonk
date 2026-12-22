import "server-only";
import { z } from "zod";
import { getCompanyBill } from "../../billing/get-company-bill";
import { countWeeklyFinishers } from "../../numbers/_utils/weekly-learners";
import { countUnnamed, countViews } from "../../people/_utils/people-page";
import { defineCapability } from "../define-capability";

export const getNumbers = defineCapability({
  command: "numbers",
  description:
    "How the company's page is doing: how many people finished a lesson in each of the last eight weeks, the newest last, and how many people learn with it or follow it.",
  effect: "read",
  input: z.strictObject({}),
  name: "get_numbers",
  output: z.object({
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
        people: z.int().meta({ description: "People who finished a lesson in it" }),
        startsOn: z.iso.date().meta({ description: "The first of its seven days" }),
      }),
    ),
  }),
  path: "/numbers",
  role: "member",
  run: async ({ organizationId, seesTeam }) => {
    const [weeks, views, unnamed] = await Promise.all([
      countWeeklyFinishers({ now: new Date(), organizationId, seesTeam }),
      countViews(organizationId),
      countUnnamed(organizationId),
    ]);

    return {
      data: {
        people: {
          following: views.following,
          named: views.everyone,
          preparingForJobs: views.jobs,
          unnamed,
        },
        weeks,
      },
      status: "ok",
    };
  },
  summary: "How many people learn, week by week",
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
