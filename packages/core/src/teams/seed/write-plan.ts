import { TEAM_PRICES } from "@zoonk/company-prices/team-amounts";
import { db, eq, foundRow, tables } from "@zoonk/db";
import { getStartOfLocalDay } from "@zoonk/utils/time-zone";
import { openPeriod } from "../../brands/billing/_utils/period";
import { endAiCeiling } from "../money/_utils/ai-ceiling";
import { TEAMS_PLAN } from "../money/_utils/teams-plan";

const REAIS_PER_DOLLAR = 5.65;
const AI_INSIDE_CENTS = 20_000n;

/** For a database that never asked the central bank. A real rate is newer, so it wins. */
async function writeOldRate(): Promise<void> {
  await db
    .insert(tables.exchangeRates)
    .values([{ currency: "brl", day: new Date("2026-01-02"), rate: String(REAIS_PER_DOLLAR) }])
    .onConflictDoNothing();
}

/** The 1st of a month, as a day. */
function monthOf(now: Date, months = 0): Date {
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + months, 1));
}

async function writeContract({
  now,
  organizationId,
  people,
  subscriptionId,
}: {
  now: Date;
  organizationId: string;
  people: number;
  subscriptionId: string;
}): Promise<void> {
  const contract = foundRow(
    await db
      .insert(tables.organizationContracts)
      .values({
        aiInside: true,
        aiInsideUpTo: AI_INSIDE_CENTS,
        contactName: "Beatriz Nogueira",
        currency: "BRL",
        endsOn: new Date(monthOf(now, 11).getTime() - 1),
        givenAt: now,
        organizationId,
        payEveryMonths: 1,
        payHow: "bankTransfer",
        people,
        price: BigInt(TEAM_PRICES.brl.person),
        priceUnit: "personMonth",
        product: "teams",
        startsOn: monthOf(now),
        state: "agreed",
        subscriptionId,
      })
      .returning(),
  );

  await db
    .insert(tables.contractPayments)
    .values(
      Array.from({ length: 11 }, (_, month) => ({
        contractId: contract.id,
        dueOn: new Date(monthOf(now, month + 1).getTime() - 1),
      })),
    );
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
  const startOf = (localDate: Date) => getStartOfLocalDay({ localDate, timeZone });

  const { id } = foundRow(
    await db.query.subscriptions.findFirst({
      columns: { id: true },
      where: { plan: TEAMS_PLAN.name, referenceId: organizationId },
    }),
  );

  await writeOldRate();

  await db
    .update(tables.subscriptions)
    .set({
      periodEnd: startOf(pays === "card" ? monthOf(now, 1) : monthOf(now, 11)),
      periodStart: startOf(monthOf(now)),
    })
    .where(eq(tables.subscriptions.id, id));

  if (pays === "contract") {
    await writeContract({ now, organizationId, people, subscriptionId: id });
  }

  await db.transaction(async (tx) => {
    await endAiCeiling(tx, { now, organizationId });

    await openPeriod(tx, {
      now,
      organizationId,
      personCents: TEAM_PRICES[country === "BR" ? "brl" : "usd"].person,
    });
  });
}
