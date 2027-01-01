import { TEAM_PRICES } from "@zoonk/company-prices/team-amounts";
import { db, foundRow, matching, tables } from "@zoonk/db";
import { getDateInTimeZone, getStartOfLocalDay } from "@zoonk/utils/time-zone";
import { openPeriod } from "../../brands/billing/_utils/period";
import { endAiCeiling } from "../money/_utils/ai-ceiling";
import { TEAMS_PLAN } from "../money/_utils/teams-plan";

/** Invented, as every price in the seed. */
export const AI_PRICE_MICROS = 5_000_000;

const REAIS_PER_DOLLAR = 5.65;
const AI_INSIDE_CENTS = 20_000n;

/** For a database that never asked the central bank. A real rate is newer, so it wins. */
async function writeOldRate(): Promise<void> {
  await db
    .insert(tables.exchangeRates)
    .values([{ currency: "brl", day: new Date("2026-01-02"), rate: String(REAIS_PER_DOLLAR) }])
    .onConflictDoNothing();
}

/** The 1st of a month by the company's own clock: on a month's last evening, UTC is in the next one. */
function monthOf({
  months = 0,
  now,
  timeZone,
}: {
  months?: number;
  now: Date;
  timeZone: string;
}): Date {
  const today = getDateInTimeZone({ date: now, timeZone });
  return new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth() + months, 1));
}

/** Runs from its first person's day, so nobody waits for a plan. `writePlan` starts it this month instead. */
export async function writeContract({
  now,
  organizationId,
  startsOn,
  timeZone,
}: {
  now: Date;
  organizationId: string;
  startsOn: Date;
  timeZone: string;
}): Promise<void> {
  const { id: subscriptionId } = foundRow(
    await db
      .insert(tables.subscriptions)
      .values({
        aiPriceMicros: AI_PRICE_MICROS,
        plan: TEAMS_PLAN.name,
        provider: "zoonk",
        referenceId: organizationId,
        status: "active",
      })
      .returning(),
  );

  await db
    .insert(tables.organizationContracts)
    .values({
      aiInside: true,
      aiInsideUpTo: AI_INSIDE_CENTS,
      contactName: "Beatriz Nogueira",
      currency: "BRL",
      endsOn: new Date(monthOf({ months: 11, now, timeZone }).getTime() - 1),
      givenAt: now,
      organizationId,
      payEveryMonths: 1,
      payHow: "bankTransfer",
      price: BigInt(TEAM_PRICES.brl.person),
      priceUnit: "personMonth",
      product: "teams",
      startsOn,
      state: "agreed",
      subscriptionId,
    });
}

export async function writePlan({
  country,
  now,
  organizationId,
  pays,
  people,
  timeZone,
}: {
  country: string;
  now: Date;
  organizationId: string;
  pays: "card" | "contract";
  people: number;
  timeZone: string;
}): Promise<void> {
  const startOfMonth = (months: number) =>
    getStartOfLocalDay({ localDate: monthOf({ months, now, timeZone }), timeZone });

  await writeOldRate();

  await (pays === "contract"
    ? db
        .update(tables.organizationContracts)
        .set({ people, startsOn: monthOf({ now, timeZone }) })
        .where(matching.organizationContracts({ organizationId }))
    : db
        .update(tables.subscriptions)
        .set({ periodEnd: startOfMonth(1), periodStart: startOfMonth(0) })
        .where(matching.subscriptions({ plan: TEAMS_PLAN.name, referenceId: organizationId })));

  await db.transaction(async (tx) => {
    await endAiCeiling(tx, { now, organizationId });

    await openPeriod(tx, {
      now,
      organizationId,
      personCents: TEAM_PRICES[country === "BR" ? "brl" : "usd"].person,
    });
  });
}
