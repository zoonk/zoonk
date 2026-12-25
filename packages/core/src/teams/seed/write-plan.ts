import { TEAM_PRICES } from "@zoonk/company-prices/team-amounts";
import { prisma } from "@zoonk/db";
import { getStartOfLocalDay } from "@zoonk/utils/time-zone";
import { openPeriod } from "../../brands/billing/_utils/period";
import { endAiCeiling } from "../money/_utils/ai-ceiling";
import { TEAMS_PLAN } from "../money/_utils/teams-plan";

const REAIS_PER_DOLLAR = 5.65;
const AI_INSIDE_CENTS = 20_000n;

/** For a database that never asked the central bank. A real rate is newer, so it wins. */
async function writeOldRate(): Promise<void> {
  await prisma.exchangeRate.createMany({
    data: [{ currency: "brl", day: new Date("2026-01-02"), rate: REAIS_PER_DOLLAR }],
    skipDuplicates: true,
  });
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
  const contract = await prisma.organizationContract.create({
    data: {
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
    },
  });

  await prisma.contractPayment.createMany({
    data: Array.from({ length: 11 }, (_, month) => ({
      contractId: contract.id,
      dueOn: new Date(monthOf(now, month + 1).getTime() - 1),
    })),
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
  const startOf = (localDate: Date) => getStartOfLocalDay({ localDate, timeZone });

  const { id } = await prisma.subscription.findFirstOrThrow({
    select: { id: true },
    where: { plan: TEAMS_PLAN.name, referenceId: organizationId },
  });

  await writeOldRate();

  await prisma.subscription.update({
    data: {
      periodEnd: startOf(pays === "card" ? monthOf(now, 1) : monthOf(now, 11)),
      periodStart: startOf(monthOf(now)),
    },
    where: { id },
  });

  if (pays === "contract") {
    await writeContract({ now, organizationId, people, subscriptionId: id });
  }

  await prisma.$transaction(async (tx) => {
    await endAiCeiling(tx, { now, organizationId });

    await openPeriod(tx, {
      now,
      organizationId,
      personCents: TEAM_PRICES[country === "BR" ? "brl" : "usd"].person,
    });
  });
}
