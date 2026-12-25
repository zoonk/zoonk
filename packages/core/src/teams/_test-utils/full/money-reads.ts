import { randomUUID } from "node:crypto";
import { type BrandPeriod, db, eq, foundRow, tables } from "@zoonk/db";
import { addDays } from "@zoonk/utils/calendar-day";
import { TEAMS_PLAN } from "../../money/_utils/teams-plan";
import { startPaying } from "../paying-team";
import { type TeamsWorld } from "../teams-world";
import { type FullRead, type Sent } from "./full-read";

const CEILING_NEARLY_USED = 1_000_000_000n;

const DAYS = {
  closed: 2,
  month: 30,
  paused: 20,
  pausedNow: 5,
  resumed: 10,
  resumedNow: 3,
  toContract: 15,
};

const FAR_OFF = new Date("2099-01-08");

async function spendAi(period: BrandPeriod): Promise<void> {
  const { id: periodId, organizationId } = period;

  await db
    .insert(tables.brandCharges)
    .values(
      (["call", "chat", "help", "newLesson"] as const).map((work) => ({
        amountMicros: 600_000n,
        kind: "ai" as const,
        occurredAt: new Date(),
        organizationId,
        periodId,
        sourceKey: randomUUID(),
        work,
      })),
    );
}

/** By card, with a limit, most of its first month's AI used, and a month before it that a failed card closed. */
async function payByCard(world: TeamsWorld): Promise<Sent> {
  await startPaying(world, { limit: 50 });

  const period = foundRow(
    await db.query.brandPeriods.findFirst({ where: { organizationId: world.organizationId } }),
  );

  await spendAi(period);

  await db
    .update(tables.brandPeriods)
    .set({
      pausedAt: addDays(new Date(), -DAYS.pausedNow),
      resumedAt: addDays(new Date(), -DAYS.resumedNow),
      settledMicros: CEILING_NEARLY_USED,
    })
    .where(eq(tables.brandPeriods.id, period.id));

  await db
    .insert(tables.subscriptions)
    .values({
      periodStart: addDays(new Date(), DAYS.toContract),
      plan: TEAMS_PLAN.name,
      provider: "zoonk",
      referenceId: world.organizationId,
      status: "active",
    });

  return {};
}

async function payAfterFailing(world: TeamsWorld): Promise<Sent> {
  await payByCard(world);

  const period = foundRow(
    await db.query.brandPeriods.findFirst({ where: { organizationId: world.organizationId } }),
  );

  const { createdAt: _createdAt, id: _id, startsAt, updatedAt: _updatedAt, ...kept } = period;

  const earlier = foundRow(
    await db
      .insert(tables.brandPeriods)
      .values({
        ...kept,
        billedAt: startsAt,
        closedAt: startsAt,
        endsAt: startsAt,
        pausedAt: addDays(startsAt, -DAYS.paused),
        resumedAt: addDays(startsAt, -DAYS.resumed),
        startsAt: addDays(startsAt, -DAYS.month),
      })
      .returning(),
  );

  await spendAi(earlier);

  await db
    .update(tables.brandPeriods)
    .set({ pausedAt: addDays(new Date(), -DAYS.closed), resumedAt: null })
    .where(eq(tables.brandPeriods.id, period.id));

  await db
    .update(tables.subscriptions)
    .set({ cancelAt: FAR_OFF, cancelAtPeriodEnd: true, status: "past_due" })
    .where(eq(tables.subscriptions.id, period.subscriptionId));

  return {};
}

/** Paid with a contract that has AI inside its price. */
async function payByContract({ organizationId }: TeamsWorld): Promise<Sent> {
  const subscription = foundRow(
    await db.query.subscriptions.findFirst({ where: { referenceId: organizationId } }),
  );

  await db
    .insert(tables.organizationContracts)
    .values({
      aiInside: true,
      aiInsideUpTo: 300n,
      currency: "USD",
      endsOn: FAR_OFF,
      organizationId,
      price: 1900n,
      priceUnit: "personMonth",
      product: "teams",
      state: "agreed",
      subscriptionId: subscription.id,
    });

  return {};
}

const inOwnWorld = (input: FullRead["input"], more: Partial<FullRead> = {}): FullRead => ({
  as: "victor",
  input,
  isOwnWorld: true,
  ...more,
});

const byCard = inOwnWorld(payByCard, { isPaid: false });

export const MONEY_READS: Partial<Record<string, readonly FullRead[]>> = {
  seeAi: [byCard],
  seeBill: [byCard, inOwnWorld(payAfterFailing, { isPaid: false }), inOwnWorld(payByContract)],
  seeClosing: [
    inOwnWorld(async ({ db: client }) => {
      await client.update(tables.teamsCompanies).set({ closedAt: new Date() });
      return {};
    }),
  ],
  seeOffer: [inOwnWorld(payByContract), byCard],
};
