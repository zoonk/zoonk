import { db, matching, tables } from "@zoonk/db";
import { addIsoDays, toIsoDay } from "@zoonk/utils/calendar-day";
import { expect } from "vitest";
import { type PlanWorld, makePlanWorld } from "./plan-world";

type Step = [day: string, change: (world: PlanWorld) => Promise<unknown>];

export type Way = {
  /** The day it closed its account, which it pays for and can start nothing on that night. */
  closed?: string;
  /** Each line on an invoice of the card, in cents. */
  card?: number[];
  name: string;
  /** The days it has a plan. Each is on one bill, and no other day is on any. */
  open: [from: string, to: string][];
  /** Each payment our team asks for: the contract, its day and its cents. */
  payments?: [contract: string, dueOn: string, cents: number][];
  steps: Step[];
  /** The day everything is over, and every month was billed. */
  until: string;
  world?: Parameters<typeof makePlanWorld>[0];
};

export const give =
  (name: string, terms: Parameters<PlanWorld["agree"]>[1]) =>
  async ({ agree }: PlanWorld) =>
    expect(agree(name, terms)).resolves.toMatchObject({ status: "given" });

export const end =
  (name: string, lastDay: string) =>
  async ({ endContract }: PlanWorld) =>
    expect(endContract(name, lastDay)).resolves.toStrictEqual({ status: "done" });

export const receive = (name: string, dueOn: string) => async (world: PlanWorld) =>
  expect(world.receive(name, dueOn)).resolves.toStrictEqual({ status: "done" });

export const card = (world: PlanWorld) => world.payByCard();
export const spend = (micros: number) => (world: PlanWorld) => world.spendOnAi(micros);

const sum = (amounts: readonly number[]) => amounts.reduce((total, amount) => total + amount, 0);

function listDays(ranges: Way["open"]): string[] {
  return ranges.flatMap(([from, to]) => {
    const days: string[] = [];

    for (let day = from; day <= to; day = addIsoDays({ day, days: 1 })) {
      days.push(day);
    }

    return days;
  });
}

async function walk(
  { closed, open, payments = [], steps, until, world: setting }: Way,
  stripe: { client: Record<string, unknown> },
) {
  const world = await makePlanWorld(setting);
  stripe.client = world.fake.client;

  const changes = [
    ...steps.map(([day]) => day),
    ...payments.map(([, due]) => due),
    ...open.map(([, last]) => last),
  ];

  // The hourly job runs on the days something changes and the day after, and finds months that passed between.
  const days = [...new Set(changes.flatMap((day) => [day, addIsoDays({ day, days: 1 })]))];

  for (const day of [...days.filter((one) => one < until), until].toSorted()) {
    world.at(day);
    // oxlint-disable-next-line no-await-in-loop -- Days come one after the other.
    await world.passHour();

    for (const [, change] of steps.filter(([on]) => on === day)) {
      // oxlint-disable-next-line no-await-in-loop -- The same.
      await change(world);
    }

    // oxlint-disable-next-line no-await-in-loop -- The same.
    const isOpen = await world.isOpenOn(day);
    // oxlint-disable-next-line no-await-in-loop -- The same.
    const { month, plan } = await world.readBill();

    const known = steps.some(([on], index) => index === 0 && on <= day);
    const expected = known && day !== closed && open.some(([from, to]) => from <= day && day <= to);

    expect({ day, isOpen, month: month !== null, plan: plan.kind !== "none" }).toStrictEqual({
      day,
      isOpen: expected,
      month: expected,
      plan: expected,
    });
  }

  return world;
}

/**
 * Walks through its days and holds three things together all the way: what the page says, what the ledger says
 * and what the company is asked to pay. Each day it had a plan is on one bill, and no other day is.
 */
export async function checkWay(
  way: Way,
  stripe: { client: Record<string, unknown> },
): Promise<void> {
  const world = await walk(way, stripe);

  const [asked, ledger, { bills }] = await Promise.all([
    world.readAsked(),
    world.readLedger(),
    world.readBill(),
  ]);

  expect({
    card: asked.card,
    payments: asked.payments.map(({ cents, contract, dueOn }) => [contract, dueOn, cents]),
  }).toStrictEqual({ card: way.card ?? [], payments: way.payments ?? [] });

  // The ledger owes what was added to payments and what the card's invoices say, and nothing else.
  expect(ledger).toStrictEqual({ card: sum(asked.card), contracts: asked.extra });

  expect(sum(bills.map(({ totalCents }) => totalCents))).toBe(
    sum([...asked.card, ...asked.payments.map(({ cents }) => cents ?? 0)]),
  );

  const billed = bills.flatMap(({ firstDay, lastDay }) =>
    listDays([[toIsoDay(firstDay), toIsoDay(lastDay)]]),
  );

  expect(billed.toSorted()).toStrictEqual(listDays(way.open));

  await expect(
    db.$count(
      tables.brandPeriods,
      matching.brandPeriods({ billedAt: { isNull: true }, organizationId: world.organizationId }),
    ),
  ).resolves.toBe(0);
}
