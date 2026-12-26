import { expect } from "vitest";
import { inTurn } from "../../../_utils/in-turn";
import { after } from "../model-calendar";
import { findMonthOf, keyOf } from "../model-plans";
import { MICROS_PER_CENT } from "../plan-steps";
import { makeBrand } from "./brand-beside";
import { addOne } from "./happened";
import { type Life } from "./life";
import { COUNTRIES } from "./places";
import { type Kind } from "./work-world";

export type MakeStep =
  /** `about`: which lesson, plan or test it is, so one that failed can be asked for again. */
  | { about: string; cents: number[]; kind: Kind; name: string; what: "something is being made" }
  | { cents: number; name: string; what: "another call comes" }
  /** Two of them at the same moment, and another call of each at that moment too. */
  | {
      isMade: boolean;
      isTwice: boolean;
      late: number | null;
      names: string[];
      what: "it's there or it fails";
    };

type Of<What extends MakeStep["what"]> = Extract<MakeStep, { what: What }>;

/** Something a company asked our AI for. All costs are what the AI charges, in cents of a dollar. */
export type Work = {
  about: string;
  began: { day: string; minute: number };
  /** All its calls so far, whoever pays for them. */
  cents: number;
  /** The day it failed. One that died does when our job next looks. */
  failedOn: string | null;
  holdId: string;
  kind: Kind;
  /** The most it may still cost, in the company's currency. */
  left: number;
  /** Which month of its plan it was first paid for in. A lesson is on that bill alone. */
  month: string | null;
  /** The plan that pays for it, and no other does. */
  plan: string;
  state: "dead" | "failed" | "going" | "there";
};

/** What was said was had, so each call is paid as it comes. The rest is paid once it's there. */
const AS_IT_GOES = new Set<Kind>(["call", "chat"]);
/** Asked for by name, so the same one can fail again and again. */
export const CAN_TIRE = new Set<Kind>(["lesson", "outline", "test"]);
const TRIES_A_DAY = 3;

/** On the month its plan is in now. Once that plan is over, the rest is ours. */
function pay({ model: { plan } }: Life, work: Work, cents: number): void {
  const payer = plan.findStill(work.plan);
  const month = payer && `${payer.from} ${findMonthOf(payer, plan.today)}`;

  if (!payer) {
    addOne("a call came after its plan ended");
  }

  if (work.month && month && work.month !== month) {
    addOne("a call came in another month");
  }

  work.month ??= month;

  if (work.kind === "lesson" && work.month !== month) {
    return;
  }

  work.left -= plan.spend(cents, payer, work.left);

  if (work.left === 0) {
    addOne("a lesson cost all it may");
  }
}

/** What failed is ours, and so is every call of it that comes later. */
function hearCall(life: Life, work: Work, cents: number): void {
  work.cents += cents;

  if (AS_IT_GOES.has(work.kind) || work.state === "there") {
    pay(life, work, cents);
  }
}

export function isTired(
  { model: { today }, works }: Life,
  { about, kind }: Pick<Work, "about" | "kind">,
): boolean {
  const failed = [...works.values()].filter(
    (work) =>
      work.kind === kind && work.about === about && work.failedOn === today && work.cents > 0,
  );

  return CAN_TIRE.has(kind) && failed.length >= TRIES_A_DAY;
}

/** We say "about" a price for a lesson, and it never costs more than twice that. Nothing else has such a price. */
const mostFor = ({ country }: Life, kind: Kind): number =>
  kind === "lesson" ? 2 * COUNTRIES[country].lesson : Number.POSITIVE_INFINITY;

export async function beginMaking(life: Life, step: Of<"something is being made">): Promise<void> {
  const { model, works, world } = life;
  const { minute, plan, today } = model;
  const { about, cents, kind, name } = step;
  const payer = plan.findPayer();
  const { holdId, status } = await world.askFor(kind, about);
  const mayPay = payer ? "held" : "unpaid";

  expect({ status }).toStrictEqual({ status: isTired(life, step) ? "tooMany" : mayPay });

  if (status === "tooMany") {
    addOne("what failed three times waits for tomorrow");
  }

  if (!payer || !holdId) {
    return;
  }

  const work: Work = {
    about,
    began: { day: today, minute },
    cents: 0,
    failedOn: null,
    holdId,
    kind,
    left: mostFor(life, kind),
    month: null,
    plan: keyOf(payer),
    state: "going",
  };

  works.set(name, work);
  // Setting money aside for it opens the month.
  plan.openNow();

  await inTurn(cents, async (some) => {
    await world.spendOn(holdId, some * MICROS_PER_CENT);
    hearCall(life, work, some);
  });

  life.brand ??= await makeBrand();
  await life.brand.begin(name, { cents, kind });
}

/** Its pictures once a lesson opened, or an answer that took a day, whatever became of the rest. */
export async function comeLate(
  life: Life,
  { cents, name }: Of<"another call comes">,
): Promise<void> {
  const work = life.works.get(name);

  if (work) {
    await life.world.spendOn(work.holdId, cents * MICROS_PER_CENT);
    hearCall(life, work, cents);
    await life.brand?.spend(name, cents);
  }
}

/** A run that goes on for a day is dead, and nobody says how it ended. */
export function findDead({ model: { minute, today }, works }: Life): void {
  for (const work of works.values()) {
    const { began, kind, state } = work;
    const isOld = today > after(began.day, 1) || (today > began.day && minute >= began.minute);

    if (state === "going" && isOld && !AS_IT_GOES.has(kind)) {
      work.state = "dead";
    }
  }
}

/** Our job gives up on whoever is, but not while their card is paused. */
export function buryDead(life: Life): void {
  const { plan, today } = life.model;
  findDead(life);

  for (const work of life.works.values()) {
    if (work.state === "dead" && (plan.isOpen() || !plan.findStill(work.plan))) {
      work.failedOn ??= today;
    }
  }
}

/** Once it's there it's paid, once, in the month it's ready in. */
export async function endMaking(
  life: Life,
  { isMade, isTwice, late, names }: Of<"it's there or it fails">,
): Promise<void> {
  const { model, works, world } = life;

  const ending = names.flatMap((name) => {
    const work = works.get(name);
    return work?.state === "going" ? [work] : [];
  });

  // Nothing gets made without a call.
  const made = new Set(ending.filter(({ cents }) => isMade && cents > 0));
  const isThere = (work: Work) => made.has(work);

  await Promise.all(
    ending.flatMap((work) => [
      world.end(work.holdId, { isMade: isThere(work), isTwice }),
      ...(late === null ? [] : [world.spendOn(work.holdId, late * MICROS_PER_CENT)]),
    ]),
  );

  await inTurn(names, async (name) => {
    await life.brand?.end(name, isMade);
    await (late === null ? null : life.brand?.spend(name, late));
  });

  if (ending.length > 1) {
    addOne("two things ended at one moment");
  }

  for (const work of ending) {
    if (late !== null) {
      hearCall(life, work, late);
    }

    if (isThere(work) && !AS_IT_GOES.has(work.kind)) {
      pay(life, work, work.cents);
    }

    work.state = isThere(work) ? "there" : "failed";
    work.failedOn = isThere(work) ? null : model.today;
  }
}
