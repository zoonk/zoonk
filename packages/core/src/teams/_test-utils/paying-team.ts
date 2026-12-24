import { type BrandPeriod, prisma } from "@zoonk/db";
import { MS_PER_DAY } from "@zoonk/utils/date";
import { setAiPrice } from "../../_test-utils/company-learner";
import { MICROS_PER_DOLLAR } from "../../brands/billing/_utils/bill-amounts";
import { openPeriod } from "../../brands/billing/_utils/period";
import { TEAMS_PLAN } from "../money/_utils/teams-plan";
import { makeCompany } from "./teams-world";

/** What a dollar is in reais in every test, so a sum can be done by hand. */
export const REAIS_PER_DOLLAR = 5;
const PERSON_CENTS = { BR: 1900, US: 500 } as const;
const DAYS_IN = 10;
const DAYS_LEFT = 20;

/** Our price for AI, and a rate newer than any other, since every file shares the table of rates. */
export async function setMoney(): Promise<void> {
  setAiPrice();

  await prisma.exchangeRate.createMany({
    data: [{ currency: "brl", day: new Date("2999-01-01"), rate: REAIS_PER_DOLLAR }],
    skipDuplicates: true,
  });
}

type Plan = {
  country?: "BR" | "US";
  /** Of its AI in a month, in its own currency. */
  limit?: number;
};

/** The company gets a plan by card, ten days into a month that's open. */
export async function startPaying(
  { db, organizationId }: Pick<Awaited<ReturnType<typeof makeCompany>>, "db" | "organizationId">,
  { country = "US", limit }: Plan = {},
) {
  await setMoney();
  const now = Date.now();

  await db.teamsCompany.updateMany({
    data: { aiLimitMicros: limit ? BigInt(limit * MICROS_PER_DOLLAR) : null, country },
    where: {},
  });

  const subscription = await prisma.subscription.create({
    data: {
      periodEnd: new Date(now + DAYS_LEFT * MS_PER_DAY),
      periodStart: new Date(now - DAYS_IN * MS_PER_DAY),
      plan: TEAMS_PLAN.name,
      provider: "stripe",
      referenceId: organizationId,
      status: "active",
      stripeSubscriptionId: `sub_${organizationId}`,
    },
  });

  await prisma.$transaction((tx) =>
    openPeriod(tx, { now: new Date(now), organizationId, personCents: PERSON_CENTS[country] }),
  );

  return subscription;
}

export async function payingTeam(plan: Plan = {}) {
  const company = await makeCompany();
  return { ...company, subscription: await startPaying(company, plan) };
}

export function readMonth(organizationId: string): Promise<BrandPeriod> {
  return prisma.brandPeriod.findFirstOrThrow({
    orderBy: { startsAt: "desc" },
    where: { organizationId },
  });
}
