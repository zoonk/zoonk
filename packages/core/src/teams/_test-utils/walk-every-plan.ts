import { db, eq, tables } from "@zoonk/db";
import { expect } from "vitest";
import { FIRST_DAY, findChangeDay, findNextStart } from "./case-days";
import { checkNow } from "./check-plan";
import { expectAllAsked } from "./expect-all-asked";
import { after, before, findMonth } from "./model-calendar";
import { listLastDays } from "./model-money";
import { type PlanCase, WAYS, type Way, isCard, namePlanCase } from "./plan-cases";
import { PlanModel } from "./plan-model";
import {
  FEW_CENTS,
  LIMIT_CENTS,
  MICROS_PER_CENT,
  type Turn,
  agree,
  cancelCard,
  closeAgain,
  closeAndOpen,
  endPlan,
  keepCard,
  payByCard,
  payFirst,
  spend,
  toContract,
} from "./plan-steps";
import { makePlanWorld } from "./plan-world";

const PEOPLE = ["Ada", "Jo"];

const DAYS_TO_START = { "in 40 days": 40, today: 0, tomorrow: 1, yesterday: -1 };

const MORNING = 10;
const JUST_BEFORE_MIDNIGHT = 23.8;
const LATE = 23.9;
const JUST_AFTER_MIDNIGHT = 0.02;

/** So it's never silent for a whole month of a card. */
const DAYS_SILENT = 20;
const DAYS_AFTER = 2;
const DAYS_AFTER_FAILING = 9;
const LAST_MONTH_DAYS = 34;
const PRESSES = new Set<PlanCase["change"]>(["buy a card", "cancel the card", "keep the card"]);

const check = (turn: Turn) => checkNow({ ...turn, isWhole: true });

async function checkAt(turn: Turn, hour: number): Promise<void> {
  turn.world.at(turn.model.today, hour);
  await check(turn);
}

/** Stripe's news and then our job, an hour later again when Stripe failed once. We hear if any of them answered. */
async function runHour(turn: Turn, { hasJob }: { hasJob: boolean }): Promise<void> {
  const { hour, it, model, world } = turn;
  world.at(model.today, hour);
  model.isHourPast = true;
  const answers = [await world.hearNews()];

  if (hasJob) {
    answers.push(await world.runJob());

    if (it.stripe === "fails once") {
      answers.push(await world.runJob());
    }

    model.runJob();
  }

  if (!turn.isSilent && answers.some(({ error }) => !error)) {
    model.hear();
  }

  await check(turn);
}

/** All day long. A press still gets its answer, and what else happened comes after midnight. */
function holdNews(turn: Turn): void {
  const { it, world } = turn;

  if (it.stripe === "tells us after midnight, twice" && !turn.hasFailed) {
    turn.hasFailed = true;
    turn.isSilent = true;
    world.fake.fail(world.customer, Number.POSITIVE_INFINITY);
  }
}

function answer(turn: Turn): void {
  turn.isSilent = false;
  turn.world.fake.fail(turn.world.customer, 0);
}

async function tellNews(turn: Turn): Promise<void> {
  const { it, model, world } = turn;

  if (it.stripe === "tells us after midnight, twice" && turn.isSilent) {
    answer(turn);
    world.at(model.today, JUST_AFTER_MIDNIGHT);
    await world.hearAgain();
    model.hear();
    await check(turn);
  }
}

/** What Stripe misses is what was pressed, or else that a contract took a card's place. */
function startSilence(turn: Turn, isPressed = false): void {
  const { it, model, world } = turn;
  const { change, stripe } = it;
  const next = model.getNext();
  const starts = model.contracts.some((one) => !one.isTakenBack && one.from === model.today);
  const isAsked = PRESSES.has(change) || !next;
  const isFailing = stripe === "fails once" || stripe === "fails all along";

  if (!isFailing || turn.hasFailed || !(isPressed ? isAsked : starts)) {
    return;
  }

  turn.hasFailed = true;
  turn.isSilent = stripe === "fails all along";
  world.fake.fail(world.customer, turn.isSilent ? Number.POSITIVE_INFINITY : 1);
}

/** Each day something changes: at midnight before our job, and after it. When it's late, that's a day later. */
async function passUntil(turn: Turn, until: string): Promise<void> {
  const { model } = turn;
  let isOwed = true;

  while (model.today < until) {
    const yesterday = model.getRunning();
    const isChanged = model.turnDay();
    const running = model.getRunning();
    const isWatched = isChanged || isOwed || model.today === until;

    if (turn.isChanged) {
      startSilence(turn);
      // oxlint-disable-next-line no-await-in-loop -- Days come one after the other.
      await tellNews(turn);
    } else if (model.today === findChangeDay(turn.it)) {
      holdNews(turn);
    }

    if (isWatched) {
      // oxlint-disable-next-line no-await-in-loop -- Days come one after the other.
      await checkAt(turn, JUST_AFTER_MIDNIGHT);
    }

    if (running && running !== yesterday) {
      // oxlint-disable-next-line no-await-in-loop -- The same.
      await spend(turn, FEW_CENTS);
    }

    if (isWatched) {
      // oxlint-disable-next-line no-await-in-loop -- The same.
      await runHour(turn, { hasJob: isOwed || !turn.isJobLate });
    }

    isOwed = turn.isJobLate && isChanged;
  }
}

async function start(turn: Turn): Promise<void> {
  const { it, model, world } = turn;
  const { job, next, now } = it;
  const isAtMidnight = job === "just after midnight" && findChangeDay(it) === FIRST_DAY;

  if (now !== "none" && !isCard(now)) {
    await agree(turn, toContract(now, { from: FIRST_DAY, name: "now" }));
  }

  if (isCard(now) || !isAtMidnight) {
    await (isAtMidnight ? turnToMidnight(turn) : passUntil(turn, FIRST_DAY));
  }

  if (isCard(now)) {
    await payByCard(turn);
  }

  if (now === "canceled card") {
    await cancelCard(turn);
  }

  if (now === "card that fails") {
    await world.declineCard();

    if (model.card) {
      model.card.failsNext = true;
    }
  }

  if (next) {
    await agree(turn, toContract(next, { from: findNextStart(now), name: "next" }));
    await payFirst(turn, "next");
  }

  await spend(turn, LIMIT_CENTS);
}

async function turnToMidnight(turn: Turn): Promise<void> {
  turn.model.turnDay();
  turn.world.at(turn.model.today, JUST_AFTER_MIDNIGHT);
}

/** Another way to pay each time, by where the case is in the list. */
const pickWay = (it: PlanCase): Way => {
  const parts = JSON.stringify(it);
  return WAYS[parts.length % WAYS.length] ?? "trial";
};

async function makeChange(turn: Turn): Promise<void> {
  const { it, model } = turn;
  const { today } = model;
  const running = model.getRunning();
  const next = model.getNext();

  if (it.change === "buy a card") {
    await payByCard(turn);
  } else if (it.change === "cancel the card") {
    await cancelCard(turn);
  } else if (typeof it.change === "string" && it.change.startsWith("close")) {
    await closeAndOpen(turn, it.change);
  } else if (it.change === "keep the card") {
    await keepCard(turn);
  } else if (it.change === "take back the next" && next) {
    await endPlan(turn, { contract: next, lastDay: today });
  } else if (typeof it.change === "object" && "agreeFrom" in it.change) {
    const from = after(today, DAYS_TO_START[it.change.agreeFrom]);
    await agree(turn, toContract(pickWay(it), { from, name: "changed" }));
  } else if (typeof it.change === "object" && running) {
    const last = listLastDays(model, running)?.to ?? today;

    const lastDay = {
      "a day too late": after(last, 1),
      "the last it can": last,
      today,
      tomorrow: after(today, 1),
    }[it.change.endOn];

    await endPlan(turn, { contract: running, lastDay });
  }
}

/** Until the next plan began, or else until this one would have ended. */
function findLastDay({ isSilent, it, model }: Turn): string {
  const { today } = model;
  const next = model.getNext();
  const running = model.getRunning();
  const last = running && (model.findStop(running) ?? running.end);
  const isFailing = model.card?.failsNext && !model.card.failedOn;

  const month =
    model.card && after(findMonth(model.card.from, today).to, isFailing ? DAYS_AFTER_FAILING : 1);

  const until = next?.from ?? [today, last ?? today, month ?? today].toSorted().at(-1) ?? today;
  const wanted = after(until, DAYS_AFTER);
  const latest = after(today, DAYS_SILENT);
  return it.stripe !== "answers" && isSilent && latest < wanted ? latest : wanted;
}

/** Everything is over the day after, whatever Stripe heard, and then it answers and sends its last invoice. */
async function finish(turn: Turn): Promise<void> {
  const { it, model, world } = turn;
  const { today } = model;
  const next = model.getNext();
  const running = model.getRunning();
  turn.isJobLate = false;

  if (next) {
    await endPlan(turn, { contract: next, lastDay: today });
  }

  if (running && running.endedOn !== today) {
    await endPlan(turn, { contract: running, lastDay: today });
  }

  await passUntil(turn, after(today, 1));

  if (typeof it.change === "string" && it.change.endsWith("open again")) {
    await closeAgain(turn);
  }

  answer(turn);
  await runHour(turn, { hasJob: true });

  if (model.card) {
    await cancelCard(turn);
    await passUntil(turn, after(model.today, LAST_MONTH_DAYS));
  }

  await expectAllAsked(turn);

  // Whatever happened to every card before, its owner can always add another.
  await expect(world.canPay()).resolves.toBe(!model.isClosed);
}

async function walk(turn: Turn): Promise<void> {
  const { it, model, world } = turn;
  const day = findChangeDay(it);
  turn.isJobLate = it.job === "a day late";
  await start(turn);

  if (it.job === "just after midnight") {
    if (model.today < day) {
      await passUntil(turn, before(day));
      await turnToMidnight(turn);
    }
  } else {
    await passUntil(turn, day);
  }

  if (it.job === "just before midnight") {
    turn.hour = LATE;
    world.at(day, JUST_BEFORE_MIDNIGHT);
  }

  if (day === FIRST_DAY || it.job === "just after midnight") {
    holdNews(turn);
  }

  if (turn.isSilent && PRESSES.has(it.change)) {
    answer(turn);
  }

  startSilence(turn, true);
  await makeChange(turn);
  turn.isChanged = true;

  if (!model.hasClosedToday()) {
    await world.join("Kai", day);
    model.come("Kai");
  }

  await spend(turn, FEW_CENTS);
  await check(turn);

  if (it.job === "just after midnight") {
    await runHour(turn, { hasJob: true });
  }

  await passUntil(turn, findLastDay(turn));
  await finish(turn);
}

/**
 * One company through one of the cases, against the model's own arithmetic at each moment something changes: what
 * its owner reads, what our team sees and can press, whether anybody gets in, and at the end every cent.
 */
export async function expectPlanCase(
  it: PlanCase,
  stripe: { client: Record<string, unknown> },
): Promise<void> {
  const world = await makePlanWorld({
    people: PEOPLE,
    since: before(FIRST_DAY),
    timeZone: "America/Phoenix",
  });

  stripe.client = world.fake.client;
  const model = new PlanModel(PEOPLE, before(FIRST_DAY));

  await world.db
    .update(tables.teamsCompanies)
    .set({ aiLimitMicros: BigInt(LIMIT_CENTS * MICROS_PER_CENT) });

  const turn: Turn = {
    hasFailed: false,
    hour: MORNING,
    isChanged: false,
    isJobLate: false,
    isSilent: false,
    it,
    model,
    world,
  };

  try {
    await walk(turn);
  } catch (error) {
    throw new Error(`${namePlanCase(it)}\n${model.today}: ${String(error)}`, { cause: error });
  }

  // Our team's list reads every company, so it stays as long as one.
  await db
    .delete(tables.teamsCompanies)
    .where(eq(tables.teamsCompanies.organizationId, world.organizationId));
}
