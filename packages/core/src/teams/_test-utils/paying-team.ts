import { type BillCurrency } from "@zoonk/company-prices/bill-currencies";
import { db, foundRow, tables } from "@zoonk/db";
import { TEST_AI_PRICE } from "@zoonk/testing/fixtures/subscriptions";
import { MS_PER_DAY } from "@zoonk/utils/date";
import { getBillPeriod } from "../../_test-utils/company-learner";
import { MICROS_PER_DOLLAR } from "../../brands/billing/_utils/bill-amounts";
import { openPeriod } from "../../brands/billing/_utils/period";
import { TEAMS_PLAN } from "../money/_utils/teams-plan";
import { makeCompany } from "./teams-world";

/** One for each currency a bill can be in, or a company in it would fail whoever lists every company. */
const PER_DOLLAR: Record<Exclude<BillCurrency, "usd">, string> = {
  brl: "5",
  eur: "1",
  gbp: "1",
  mxn: "20",
};

/** Newer than any other, since every file shares the table of rates. */
const RATED_ON = new Date("2999-01-01");
const PERSON_CENTS = { BR: 1900, US: 500 } as const;
const DAYS_IN = 10;
const DAYS_LEFT = 20;

export async function setMoney(): Promise<void> {
  await db
    .insert(tables.exchangeRates)
    .values(
      Object.entries(PER_DOLLAR).map(([currency, rate]) => ({ currency, day: RATED_ON, rate })),
    )
    .onConflictDoNothing();
}

type Plan = { country?: "BR" | "US"; limit?: number };

export async function startPaying(
  {
    db: client,
    organizationId,
  }: Pick<Awaited<ReturnType<typeof makeCompany>>, "db" | "organizationId">,
  { country = "US", limit }: Plan = {},
) {
  await setMoney();
  const now = Date.now();

  await client
    .update(tables.teamsCompanies)
    .set({ aiLimitMicros: limit ? BigInt(limit * MICROS_PER_DOLLAR) : null, country });

  const subscription = foundRow(
    await db
      .insert(tables.subscriptions)
      .values({
        aiPriceMicros: TEST_AI_PRICE * MICROS_PER_DOLLAR,
        periodEnd: new Date(now + DAYS_LEFT * MS_PER_DAY),
        periodStart: new Date(now - DAYS_IN * MS_PER_DAY),
        plan: TEAMS_PLAN.name,
        provider: "stripe",
        referenceId: organizationId,
        status: "active",
        stripeSubscriptionId: `sub_${organizationId}`,
      })
      .returning(),
  );

  await db.transaction((tx) =>
    openPeriod(tx, { now: new Date(now), organizationId, personCents: PERSON_CENTS[country] }),
  );

  return subscription;
}

export async function payingTeam(plan: Plan = {}) {
  const company = await makeCompany();
  return { ...company, subscription: await startPaying(company, plan) };
}

export const readMonth = (organizationId: string) => getBillPeriod(organizationId);
