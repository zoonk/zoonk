import { expect } from "vitest";
import { checkNow } from "./check-plan";
import { expectAllAsked } from "./expect-all-asked";
import { CARD_MONTH, PlanModel } from "./plan-model";
import { makePlanWorld } from "./plan-world";
import { ACTIONS, type Turn, cancelCard } from "./random-actions";
import { makeRandom } from "./random-numbers";

const DAYS_TO_WAIT = { from: 1, to: 40 };
const THINGS_DONE = { from: 4, to: 18 };
const REAIS_PER_DOLLAR = 5;
const JUST_AFTER_MIDNIGHT = 0.02;
const MORNING = 10;
const PEOPLE = ["Ada", "Jo"];

/** One wait in five our job is down. Stripe's own news still comes. */
const IS_DOWN = [true, false, false, false, false] as const;

async function checkNight(turn: Turn): Promise<void> {
  const { model, world } = turn;
  await checkNow(turn);
  const isOpen = await world.isOpenOn(model.today);

  expect(isOpen).toBe(model.isOpen());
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

    if (isWatched || changed) {
      world.at(model.today, MORNING);
      model.isCardHourPast = true;
      // oxlint-disable-next-line no-await-in-loop -- The same.
      await world.hearNews();
    }

    if ((isWatched || changed) && (!isDown || isLast)) {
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
  await expectAllAsked(turn);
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
        const isDown = random.pick(IS_DOWN);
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
