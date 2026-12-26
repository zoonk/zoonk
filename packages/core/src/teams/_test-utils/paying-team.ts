import { type BrandPeriod, db, foundRow, tables } from "@zoonk/db";
import { MS_PER_DAY } from "@zoonk/utils/date";
import { setAiPrice } from "../../_test-utils/company-learner";
import { MICROS_PER_DOLLAR } from "../../brands/billing/_utils/bill-amounts";
import { openPeriod } from "../../brands/billing/_utils/period";
import { TEAMS_PLAN } from "../money/_utils/teams-plan";
import { makeCompany } from "./teams-world";

const REAIS_PER_DOLLAR = 5;
const PERSON_CENTS = { BR: 1900, US: 500 } as const;
const DAYS_IN = 10;
const DAYS_LEFT = 20;

/** The rate is newer than any other, since every file shares the table of rates. */
export async function setMoney(): Promise<void> {
  setAiPrice();

  await db
    .insert(tables.exchangeRates)
    .values([
      { currency: "brl", day: new Date("2999-01-01"), rate: String(REAIS_PER_DOLLAR) },
      { currency: "eur", day: new Date("2999-01-01"), rate: "1" },
      { currency: "gbp", day: new Date("2999-01-01"), rate: "1" },
      { currency: "mxn", day: new Date("2999-01-01"), rate: "20" },
    ])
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

export function readMonth(organizationId: string): Promise<BrandPeriod> {
  return db.query.brandPeriods
    .findFirst({ orderBy: { startsAt: "desc" }, where: { organizationId } })
    .then(foundRow);
}
