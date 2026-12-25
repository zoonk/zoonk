import { db, matching, sum, tables } from "@zoonk/db";
import { expect } from "vitest";
import { CARD_MONTH, PlanModel } from "./plan-model";
import { type PlanWorld, makePlanWorld } from "./plan-world";
import { ACTIONS, MICROS_PER_CENT, type Turn, cancelCard, readPayments } from "./random-actions";
import { makeRandom } from "./random-numbers";
import { checkBills } from "./walk-plan";

const DAYS_TO_WAIT = { from: 1, to: 40 };
const THINGS_DONE = { from: 4, to: 18 };

/** One wait in five our job is down, unless there's a card, whose week starts when we hear that it failed. */
const IS_DOWN = [true, false, false, false, false] as const;

/** Received payments and what months added to others: neither is ever less than it was. */
async function readKept(world: PlanWorld) {
  const payments = await readPayments(world);

  return {
    extra: payments.reduce((total, { extra }) => total + Number(extra), 0),
    received: payments
      .filter(({ paidOn }) => paidOn !== null)
      .map(({ amount, id }) => `${id} ${amount}`)
      .toSorted(),
  };
}

async function checkNight({ model, world }: Turn, kept: Awaited<ReturnType<typeof readKept>>) {
  const isOpen = await world.isOpenOn(model.today);
  const { plan } = await world.readBill();
  const isPaused = !model.current && model.isPaused(model.today);

  expect({
    isOpen,
    isPaused: plan.kind === "card" && plan.isPaused,
    plan: plan.kind,
  }).toStrictEqual({
    isOpen: model.getPlan() !== "none" && !isPaused,
    isPaused,
    plan: model.getPlan(),
  });

  const now = await readKept(world);

  expect(now.extra).toBeGreaterThanOrEqual(kept.extra);
  expect(now.received).toStrictEqual(expect.arrayContaining(kept.received));

  return now;
}

/** Our hourly job runs whenever something changes and the day after, unless it's down. */
async function passDays({ model, world }: Turn, days: number, isDown: boolean): Promise<void> {
  let changed = false;

  for (let passed = 0; passed < days; passed += 1) {
    const changes = model.turnDay();

    if ((changes || changed || passed === days - 1) && (!isDown || passed === days - 1)) {
      world.at(model.today);
      // oxlint-disable-next-line no-await-in-loop -- Days come one after the other.
      await world.passHour();
    }

    changed = changes;
  }
}

async function finish(turn: Turn): Promise<void> {
  const { model, received, world } = turn;

  // The newest first: taking one back leaves the ones it was going to take the place of.
  for (const contract of model.contracts.toReversed()) {
    const { from, isGone, name } = contract;

    const isAhead = contract === model.current || from > model.today;

    // One can't be ended twice on one day.
    if (!isGone && isAhead && contract.stop !== model.today) {
      // oxlint-disable-next-line no-await-in-loop -- One at a time, as our team does.
      const { status } = await world.endContract(name, model.today);

      expect({ name, status }).toStrictEqual({ name, status: "done" });

      contract.stop = model.today;
      contract.isGone = from > model.today;
    }
  }

  await cancelCard(turn);
  await passDays(turn, 2 * CARD_MONTH + 1, false);

  const asked = await checkBills(world, model.listBilledDays());
  const fixed = asked.payments.reduce((total, { cents }) => total + (cents ?? 0), 0) - asked.extra;

  expect({ fixed }).toStrictEqual({ fixed: model.sumFixed(received) });

  const [ai] = await db
    .select({ micros: sum(tables.brandCharges.amountMicros).mapWith(Number) })
    .from(tables.brandCharges)
    .where(matching.brandCharges({ kind: "ai", organizationId: world.organizationId }));

  expect(ai?.micros ?? 0).toBe(model.spentCents * MICROS_PER_CENT);
}

/**
 * A company that our team, its owner, Stripe and time do anything to, in any order. After each thing: it's open
 * when its plan says so, its page says the same plan, and nothing it paid or owes is gone. At the end: its page,
 * the ledger and what it was asked for are one, and each day it had a plan is on one bill.
 */
export async function expectRandomWalk(
  seed: number,
  stripe: { client: Record<string, unknown> },
): Promise<void> {
  const random = makeRandom(seed);

  const [country, timeZone] = random.pick([
    ["BR", "America/Sao_Paulo"],
    ["US", "America/Phoenix"],
  ] as const);

  const world = await makePlanWorld({ country, timeZone });
  stripe.client = world.fake.client;
  const turn: Turn = { model: new PlanModel(), random, received: new Set(), world };
  const { model } = turn;
  const done: string[] = [];

  try {
    let kept = await readKept(world);

    for (let count = random.between(THINGS_DONE); count > 0; count -= 1) {
      // oxlint-disable-next-line no-await-in-loop -- One thing after the other.
      const words = await random.pick(ACTIONS)(turn);

      if (words) {
        done.push(`${model.today}: ${words}`);
        // oxlint-disable-next-line no-await-in-loop -- The same.
        kept = await checkNight(turn, kept);
        const isDown = !model.card && random.pick(IS_DOWN);
        // oxlint-disable-next-line no-await-in-loop -- The same.
        await passDays(turn, random.pick([1, random.between(DAYS_TO_WAIT)]), isDown);
      }
    }

    done.push(`${model.today}: the end`);
    await finish(turn);
  } catch (error) {
    throw new Error(`Seed ${seed}\n${done.join("\n")}\n${String(error)}`, { cause: error });
  }
}
