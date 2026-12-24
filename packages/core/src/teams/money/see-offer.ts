import "server-only";
import { BILL_CURRENCIES, getBillCurrency } from "@zoonk/company-prices/bill-currencies";
import { TEAM_PRICES } from "@zoonk/company-prices/team-amounts";
import { prisma } from "@zoonk/db";
import { DEFAULT_CURRENCY } from "@zoonk/utils/currency";
import { z } from "zod";
import { toCents } from "../../brands/billing/_utils/bill-amounts";
import { findLivePlan } from "../../companies/money/find-live-plan";
import { defineTeamsRead } from "../access/define-teams-capability";
import { notThere } from "../access/teams-answer";
import { hasLivePlan } from "../has-live-plan";
import {
  countPeople,
  countWaitingForPlan,
  findOwnerName,
  listTeamsBillSettings,
} from "./_utils/teams-bill-settings";
import { TEAMS_PLAN } from "./_utils/teams-plan";

/** What's said before a company starts paying, to its owner or to whoever has to ask one. */
export const seeOffer = defineTeamsRead({
  input: z.strictObject({}),
  name: "seeOffer",
  needs: "runs",
  output: z.object({
    /** What each person costs in the month its card pays for now. Null before it pays, and with a contract. */
    cardCents: z.int().positive().nullable(),
    currency: z.string(),
    /** It closed its account, so it opens again before anything else. */
    isClosed: z.boolean(),
    /** Our team agreed on its price, so the list's isn't what it pays. */
    isContract: z.boolean(),
    isOwner: z.boolean(),
    isPaying: z.boolean(),
    limitCents: z.int().nullable(),
    on: z.object({ calls: z.boolean(), chats: z.boolean() }),
    /** Who to ask, when it isn't them. */
    ownerName: z.string().nullable(),
    people: z.int().nonnegative(),
    personCents: z.int().positive(),
    /** Whoever is on its list and gets in once it pays. */
    waiting: z.int().nonnegative(),
  }),
  reach: "company",
  run: async ({ actor: { organizationId, role }, now }) => {
    const [[company], isPaying, plan, people, ownerName, waiting] = await Promise.all([
      listTeamsBillSettings(prisma, [organizationId]),
      hasLivePlan(organizationId, { now }),
      findLivePlan(prisma, { now, organizationId, planName: TEAMS_PLAN.name }),
      countPeople(prisma, organizationId),
      findOwnerName(prisma, organizationId),
      countWaitingForPlan(prisma, organizationId),
    ]);

    if (!company) {
      return notThere();
    }

    const asked = company.currency ?? getBillCurrency(company.country);
    const currency = BILL_CURRENCIES.find((code) => code === asked) ?? DEFAULT_CURRENCY;

    const month =
      plan?.provider === "stripe"
        ? await prisma.brandPeriod.findFirst({
            orderBy: { startsAt: "desc" },
            select: { personCents: true },
            where: { subscriptionId: plan.id },
          })
        : null;

    return {
      cardCents: month?.personCents ?? null,
      currency,
      isClosed: company.closedAt !== null,
      isContract: plan?.provider === "zoonk",
      isOwner: role === "owns",
      isPaying,
      limitCents: company.aiLimitMicros === null ? null : toCents(company.aiLimitMicros),
      on: { calls: company.callsOn, chats: company.chatsOn },
      ownerName,
      people,
      personCents: TEAM_PRICES[currency].person,
      waiting: isPaying ? 0 : waiting,
    };
  },
  tool: false,
});
