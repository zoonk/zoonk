import { MS_PER_SECOND } from "@zoonk/utils/date";
import { isHourPast, isTurning, listNews } from "../model-plans";
import { hearBills } from "./bill-moves";
import { addOne } from "./happened";
import { type Life } from "./life";
import { buryDead } from "./make-moves";
import { rateOn } from "./places";

export type TimeStep =
  | { days: number; jobs: "late" | "on time" | "twice"; minute: number; what: "wait" }
  | { isTwice: boolean; what: "our jobs run" };

const JUST_AFTER_MIDNIGHT = 20;
const DAWN = 252;
const MORNING = 605;
/** When ours look, on a day that has something to find. Stripe's own news comes in the morning whatever ours do. */
const LOOKS = [JUST_AFTER_MIDNIGHT, DAWN, MORNING] as const;

const LAST_MINUTE = 1435;
const MIDNIGHT = 1440;
const BETWEEN = 3;
/** Our stand-in for Stripe turns every month five seconds early. */
const SECONDS = { early: 5, inMinute: 60, toBuy: 20 };
/** So many of them always fit before midnight. */
const FITS = 4;

export function setClock({ country, model, outside, ratedOn, world }: Life, minute: number): void {
  const { plan, today } = model;
  model.minute = minute;
  world.setClock(today, minute);
  const now = Date.now() + SECONDS.early * MS_PER_SECOND;
  plan.isHourPast = !plan.card || isHourPast(plan.card, today, now);
  outside.usdRate = rateOn(country, ratedOn);
  plan.usdRate = Number(outside.usdRate);
  world.turnSilently();
}

/** Two things never happen at the same moment, and close to midnight they're only seconds apart. */
export function passMinutes(life: Life, minutes = BETWEEN): void {
  const { minute } = life.model;
  setClock(life, minute + Math.min(minutes, (MIDNIGHT - minute) / FITS));
}

/** A card is bought between two minutes, so its months never turn at the very moment something else happens. */
export const passSeconds = (life: Life): void =>
  passMinutes(life, SECONDS.toBuy / SECONDS.inMinute);

/** What Stripe did by now, and its news of it. */
async function hearStripe({ model, world }: Life): Promise<void> {
  const { data: isNews } = await world.tellNews();

  if (isNews) {
    model.plan.hear(listNews(model.plan.cards, model.plan.getStripeDay()));
    model.letWaitingIn();
  }
}

/** Every company's pauses and bills each hour, its lists, and who can come in. */
export async function runJobs(life: Life, { isTwice }: { isTwice: boolean }): Promise<void> {
  const { lists, model, world } = life;
  life.ratedOn = model.today;
  setClock(life, model.minute);

  await (isTwice ? world.runJobTwice() : world.runJob());
  life.hearPauses();
  hearBills(life);
  buryDead(life);

  model.settleIfNeeded();
  model.plan.hear();
  model.letWaitingIn();
  model.plan.runJob();

  for (const [name, { isMoving }] of lists) {
    if (isMoving) {
      // oxlint-disable-next-line no-await-in-loop -- One list after another.
      await life.moveList(name);
    }
  }

  await world.runDoor();
  model.letWaitingIn();
  // On the day its month turns there's more to find once its hour comes.
  life.isDirty =
    !model.plan.isHourPast && model.plan.cards.some((card) => isTurning(card, model.today));
}

async function look(life: Life, minute: number, jobs: "late" | "on time" | "twice") {
  if (jobs === "late") {
    if (minute === MORNING) {
      await hearStripe(life);
    }

    return;
  }

  if (minute === DAWN) {
    await life.world.runDawn();
    life.model.settle();
  }

  await runJobs(life, { isTwice: jobs === "twice" });
}

/** Whoever comes in or leaves by a day somebody said, and what `PlanModel` says of the plan. */
function turnDay({ model, world }: Life): boolean {
  const { today: yesterday } = model;

  if (model.plan.isOpen() && world.hasNight(yesterday)) {
    addOne("the clocks changed that day");
  }

  const isChanged = model.plan.turnDay();

  return (
    isChanged ||
    model.places.some(
      (place) => !place.isOut && (place.last === yesterday || model.isWaitingToday(place)),
    )
  );
}

async function passUntil(
  life: Life,
  { jobs, minute }: { jobs: "late" | "on time" | "twice"; minute: number },
): Promise<void> {
  // Every hour, also on a day with nothing else to find.
  if (jobs !== "late" && minute >= JUST_AFTER_MIDNIGHT) {
    life.ratedOn = life.model.today;
  }

  for (const at of LOOKS) {
    if (life.isDirty && life.model.minute < at && at <= minute) {
      setClock(life, at);
      // oxlint-disable-next-line no-await-in-loop -- One after the other.
      await look(life, at, jobs);
    }
  }
}

export async function wait(
  life: Life,
  { days, jobs: picked, minute }: Extract<TimeStep, { what: "wait" }>,
): Promise<void> {
  // Of a pause nobody told us of, only our job knows.
  const jobs = life.unheardPause && picked === "late" ? "on time" : picked;

  for (let day = 0; day < days; day += 1) {
    // oxlint-disable-next-line no-await-in-loop -- Days come one after the other.
    await passUntil(life, { jobs, minute: LAST_MINUTE });
    life.isDirty = turnDay(life) || life.isDirty;
    life.model.minute = 0;
  }

  await passUntil(life, { jobs, minute });
  setClock(life, Math.max(life.model.minute, minute));
}
