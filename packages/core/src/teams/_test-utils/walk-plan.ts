import { db, matching, tables } from "@zoonk/db";
import { addIsoDays, toIsoDay } from "@zoonk/utils/calendar-day";
import { expect } from "vitest";
import { type PlanWorld, makePlanWorld } from "./plan-world";

type Step = [day: string, change: (world: PlanWorld) => Promise<unknown>];

export type Way = {
  /** Each line on an invoice of the card, in cents. */
  card?: number[];
  /** Days it had that are on no bill: the one a card's plan ends on, past its last month. */
  free?: string[];
  name: string;
  /** The days it has a plan. Each is on one bill but the free ones, and no other day is on any. */
  open: [from: string, to: string][];
  /** Days a card that failed closed it, when its page still says what to do. */
  paused?: [from: string, to: string][];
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

export const refuseToEnd =
  (name: string, lastDay: string) =>
  async ({ endContract }: PlanWorld) =>
    expect(endContract(name, lastDay)).resolves.toStrictEqual({ status: "invalid" });

/** Neither the day nor anything else about it is kept. */
export const refuseToGive =
  (terms: Parameters<PlanWorld["agree"]>[1]) =>
  async ({ agree }: PlanWorld) =>
    expect(agree("refused", terms)).resolves.toMatchObject({ status: "invalid" });

export const receive = (name: string, dueOn: string) => async (world: PlanWorld) =>
  expect(world.receive(name, dueOn)).resolves.toStrictEqual({ status: "done" });

/** There's nothing to press for it in Admin, and the write says no too. */
export const refuseToReceive = (name: string, dueOn: string) => async (world: PlanWorld) => {
  const { payments } = await world.readAsked();

  expect(
    payments.filter(
      (payment) => payment.contract === name && payment.dueOn === dueOn && payment.mayBePaid,
    ),
  ).toStrictEqual([]);

  const { status } = await world.receive(name, dueOn);

  expect(["invalid", "notFound"]).toContain(status);
};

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

function isWithin(ranges: Way["open"], day: string): boolean {
  return ranges.some(([from, to]) => from <= day && day <= to);
}

async function walk(
  { open, paused = [], payments = [], steps, until, world: setting }: Way,
  stripe: { client: Record<string, unknown> },
) {
  const world = await makePlanWorld(setting);
  stripe.client = world.fake.client;

  const changes = [
    ...steps.map(([day]) => day),
    ...payments.map(([, due]) => due),
    ...open.map(([, last]) => last),
    ...paused.flat(),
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
    const isPaused = isWithin(paused, day);
    const expected = known && isWithin(open, day);

    expect({
      day,
      isOpen,
      isPaused: plan.kind === "card" && plan.isPaused,
      month: isPaused || month !== null,
      plan: plan.kind !== "none",
    }).toStrictEqual({
      day,
      isOpen: expected,
      isPaused,
      month: expected || isPaused,
      plan: expected || isPaused,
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
  const { free = [] } = way;

  const asked = await checkBills(
    world,
    listDays(way.open).filter((day) => !free.includes(day)),
  );

  expect({
    card: asked.card.map(({ cents }) => cents),
    payments: asked.payments.map(({ cents, contract, dueOn }) => [contract, dueOn, cents]),
  }).toStrictEqual({ card: way.card ?? [], payments: way.payments ?? [] });
}

/** Once everything is over: the page, the ledger and what was asked for are one, and so are the days on them. */
async function checkBills(world: PlanWorld, days: readonly string[]) {
  const [asked, ledger, { bills, received }] = await Promise.all([
    world.readAsked(),
    world.readLedger(),
    world.readBill(),
  ]);

  // The ledger owes what months added to payments and what the card's invoices say, and nothing else.
  expect(ledger).toStrictEqual({
    card: sum(asked.card.map(({ cents }) => cents)),
    contracts: sum(asked.payments.filter(({ kind }) => kind === "used").map(({ cents }) => cents)),
  });

  // What came for a contract that was taken back is on no bill, and still shown.
  expect(
    sum([...bills.map(({ totalCents }) => totalCents), ...received.map(({ cents }) => cents)]),
  ).toBe(sum([...asked.card, ...asked.payments].map(({ cents }) => cents)));

  const billed = bills.flatMap(({ closedDays, firstDay, lastDay }) => {
    const own = listDays([[toIsoDay(firstDay), toIsoDay(lastDay)]]);

    const [from, to] = [closedDays?.firstDay, closedDays?.lastDay].map(
      (day) => day && toIsoDay(day),
    );

    return own.filter((day) => !from || !to || day < from || day > to);
  });

  expect(billed.toSorted()).toStrictEqual(days);

  await expect(
    db.$count(
      tables.brandPeriods,
      matching.brandPeriods({ billedAt: { isNull: true }, organizationId: world.organizationId }),
    ),
  ).resolves.toBe(0);

  // One of two paid at once, and one a contract ended, is canceled in Stripe too.
  expect(world.fake.rows.subscriptions.filter((one) => one.ended_at === null)).toStrictEqual([]);

  return asked;
}
