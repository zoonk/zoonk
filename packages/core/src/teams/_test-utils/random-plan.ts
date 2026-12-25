import { toIsoDay } from "@zoonk/utils/calendar-day";
import { expect } from "vitest";
import { getTeamsCustomer } from "../staff/get-teams-customer";
import { total } from "./model-calendar";
import { type Row, describePlan, listBills, listCardLines, listExpected } from "./model-money";
import { CARD_MONTH, PlanModel } from "./plan-model";
import { type PlanWorld, makePlanWorld } from "./plan-world";
import { ACTIONS, type Turn, cancelCard } from "./random-actions";
import { makeRandom } from "./random-numbers";

const DAYS_TO_WAIT = { from: 1, to: 40 };
const THINGS_DONE = { from: 4, to: 18 };
const REAIS_PER_DOLLAR = 5;
const JUST_AFTER_MIDNIGHT = 0.02;
const MORNING = 10;
const PEOPLE = ["Ada", "Jo"];

/** One wait in five our job is down, unless there's a card, whose week starts when we hear that it failed. */
const IS_DOWN = [true, false, false, false, false] as const;

const keyOf = (row: { contract: string; dueOn: string; kind?: string }) =>
  `${row.contract} ${row.dueOn} ${row.kind ?? ""}`;

const sorted = <Named extends { contract: string; dueOn: string; kind?: string }>(
  rows: readonly Named[],
) => rows.toSorted((a, b) => keyOf(a).localeCompare(keyOf(b)));

/** What our team sees of each contract, and what it can press. */
async function readAdmin(world: PlanWorld) {
  const customer = await getTeamsCustomer(world.organizationId);
  const contracts = customer.status === "ready" ? customer.contracts : [];

  return {
    rows: contracts.flatMap(({ id, payments }): Row[] =>
      payments.map(({ amount, dueOn, kind, mayBePaid, paidOn }) => ({
        cents: amount,
        contract: world.nameOf(id),
        dueOn: toIsoDay(dueOn),
        kind,
        mayBePaid,
        paidOn: paidOn && toIsoDay(paidOn),
      })),
    ),
    soFar: contracts.flatMap(({ id, soFar }) =>
      soFar.map(({ cents, dueOn }) => ({
        cents,
        contract: world.nameOf(id),
        dueOn: toIsoDay(dueOn),
      })),
    ),
  };
}

type Page = Awaited<ReturnType<PlanWorld["readBill"]>>;

function readPlan({ plan }: Page) {
  if (plan.kind === "none") {
    return { kind: "none" };
  }

  const next = plan.next && {
    price: plan.next.priceCents,
    startsOn: toIsoDay(plan.next.startsOn),
    unit: plan.next.unit,
  };

  if (plan.kind === "card") {
    return { kind: "card", next };
  }

  const { endsOn, priceCents, unit } = plan;
  return { kind: "contract", next, price: priceCents, unit, until: endsOn && toIsoDay(endsOn) };
}

const listRows = (bills: readonly { cents: number; from: string; to: string }[]) =>
  bills.map(({ cents, from, to }) => `${from} – ${to}: ${cents}`).toSorted();

/** Everything somebody could read or press at this moment, against what the model works out by itself. */
async function checkNow({ model, world }: Turn): Promise<void> {
  const page = await world.readBill();
  const expected = listExpected(model);
  const admin = await readAdmin(world);

  expect({
    plan: readPlan(page),
    rows: sorted(admin.rows),
    soFar: sorted(admin.soFar),
  }).toStrictEqual({
    plan: describePlan(model),
    rows: sorted(expected.rows),
    soFar: sorted(expected.soFar),
  });

  // Nobody knows yet for how long a card that's failing closes it.
  if (!model.card?.failedOn) {
    const shown = [...page.bills, ...(page.month ? [page.month] : [])];

    expect(
      listRows(
        shown.map(({ firstDay, lastDay, totalCents }) => ({
          cents: totalCents,
          from: toIsoDay(firstDay),
          to: toIsoDay(lastDay),
        })),
      ),
    ).toStrictEqual(listRows(listBills(model)));
  }
}

async function checkNight(turn: Turn): Promise<void> {
  const { model, world } = turn;
  await checkNow(turn);
  const isOpen = await world.isOpenOn(model.today);
  const { plan } = await world.readBill();
  const isPaused = !model.getRunning() && model.isPaused();

  expect({ isOpen, isPaused: plan.kind === "card" && plan.isPaused }).toStrictEqual({
    isOpen: model.getPlan() !== "none" && !isPaused,
    isPaused,
  });
}

/** Our hourly job runs whenever something changes and the day after, unless it's down. */
async function passDays(turn: Turn, days: number, isDown: boolean): Promise<void> {
  const { model, random, world } = turn;
  let changed = false;

  for (let passed = 1; passed <= days; passed += 1) {
    const hadCard = model.card !== null;
    const changes = model.turnDay();
    const isLast = passed === days;
    const isWatched = changes || isLast;

    // Stripe turns a card's month at ten, and everything of ours turns at midnight.
    if (isWatched && (!hadCard || model.getRunning()) && random.pick([true, false])) {
      world.at(model.today, JUST_AFTER_MIDNIGHT);
      // oxlint-disable-next-line no-await-in-loop -- Days come one after the other.
      await checkNow(turn);
    }

    if ((isWatched || changed) && (!isDown || isLast)) {
      world.at(model.today, MORNING);
      // oxlint-disable-next-line no-await-in-loop -- The same.
      await world.passHour();
      model.runJob();
    }

    changed = changes;
  }
}

async function finish(turn: Turn): Promise<void> {
  const { model, world } = turn;
  const next = model.getNext();
  const running = model.getRunning();

  if (next) {
    await expect(world.endContract(next.name, model.today)).resolves.toMatchObject({
      status: "done",
    });

    next.isTakenBack = true;
  }

  // One can't be ended twice on one day.
  if (running && running.endedOn !== model.today) {
    await expect(world.endContract(running.name, model.today)).resolves.toMatchObject({
      status: "done",
    });

    running.endedOn = model.today;
  }

  await cancelCard(turn);
  await passDays(turn, 2 * CARD_MONTH + 1, false);
  await checkNow(turn);

  const { card } = await world.readAsked();
  const lines = listCardLines(model);

  expect(card.toSorted((a, b) => a - b)).toStrictEqual(lines.toSorted((a, b) => a - b));

  // What it was asked for, the bills it can read, and nothing left to count.
  expect(listExpected(model).soFar).toStrictEqual([]);

  expect(total(listBills(model).map(({ cents }) => cents))).toBe(
    total([...lines, ...listExpected(model).rows.map(({ cents }) => cents)]),
  );
}

/**
 * A company that our team, its owner, Stripe and time do anything to, in any order. The model writes down what was
 * agreed and who was in, and works out every amount and day by itself. After each thing, and at midnight before
 * our job ran, what Admin shows and offers and what the owner reads are the model's, row by row.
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

  const world = await makePlanWorld({ country, people: PEOPLE, timeZone });
  stripe.client = world.fake.client;
  const rate = country === "BR" ? REAIS_PER_DOLLAR : 1;
  const turn: Turn = { model: new PlanModel(PEOPLE), random, rate, world };
  const { model } = turn;
  const done: string[] = [];

  try {
    for (let count = random.between(THINGS_DONE); count > 0; count -= 1) {
      // oxlint-disable-next-line no-await-in-loop -- One thing after the other.
      const words = await random.pick(ACTIONS)(turn);

      if (words) {
        done.push(`${model.today}: ${words}`);
        // oxlint-disable-next-line no-await-in-loop -- The same.
        await checkNight(turn);
        const isDown = !model.card && random.pick(IS_DOWN);
        // oxlint-disable-next-line no-await-in-loop -- The same.
        await passDays(turn, random.pick([1, random.between(DAYS_TO_WAIT)]), isDown);
      }
    }

    done.push(`${model.today}: the end`);
    await finish(turn);
  } catch (error) {
    throw new Error(`Seed ${seed}\n${done.join("\n")}\n${model.today}: ${String(error)}`, {
      cause: error,
    });
  }
}
