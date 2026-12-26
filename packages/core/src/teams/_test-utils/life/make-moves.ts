import { expect } from "vitest";
import { inTurn } from "../../../_utils/in-turn";
import { setAiLimit } from "../../money/change-ai";
import { keyOf } from "../model-plans";
import { makeBrand } from "./brand-beside";
import { addOne } from "./happened";
import { type Life } from "./life";
import { CAN_TIRE, mayBegin } from "./life-money";
import { COUNTRIES } from "./places";
import { press } from "./press";
import { type Work, isDead } from "./work";
import { type Kind } from "./work-world";

export type MakeStep =
  /** `about`: which lesson, plan or test it is, so one that failed can be asked for again. */
  | { about: string; cents: number[]; kind: Kind; name: string; what: "something is being made" }
  | { by: string; cents: number | null; what: "set a limit" }
  | { cents: number; name: string; what: "another call comes" }
  | { cents: number; name: string; what: "use AI" }
  /** Two of them at the same moment, and another call of each then too. */
  | {
      isMade: boolean;
      isTwice: boolean;
      late: number | null;
      names: string[];
      what: "it's there or it fails";
    };

type Of<What extends MakeStep["what"]> = Extract<MakeStep, { what: What }>;

/** What was said was had, so each call is paid as it comes. The rest is paid once it's there. */
const AS_IT_GOES = new Set<Kind>(["call", "chat"]);
const TRIES_A_DAY = 3;
const MICROS_IN_CENT = 10_000;

/** On the month its plan is in now. Once that plan is over, it's ours. */
function pay({ model: { plan } }: Life, work: Work, cents: number): void {
  // Whoever pays for it is looked up by the plan that's on, which opens its month.
  plan.openNow();

  if (plan.spend(cents, plan.findStill(work.plan))) {
    work.billed += cents;
  } else {
    addOne("a call came after its plan ended");
  }
}

/** A lesson is charged once, when it's settled. What's made for it after that is ours, and so is all that failed. */
function hearCall(life: Life, work: Work, cents: number): void {
  work.cents += cents;

  if (AS_IT_GOES.has(work.kind) || (!work.isWaiting && work.kind !== "lesson")) {
    pay(life, work, cents);
  }
}

/**
 * We say "about" a price for a lesson, and it never costs more than twice that. An AI is counted in millionths of a
 * dollar, so in another currency the most is a hair under, and never over.
 */
function mostOf({ country, model: { plan } }: Life, work: Work): number {
  const { lesson } = COUNTRIES[country];
  const rate = plan.rateOf(plan.findStill(work.plan));

  return work.kind === "lesson"
    ? Math.floor((2 * lesson * MICROS_IN_CENT) / rate) / MICROS_IN_CENT
    : work.cents;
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

/** What asking for one more says, in the order somebody hears it. */
function answerAsked(life: Life, asked: Pick<Work, "about" | "kind">): string {
  if (isTired(life, asked)) {
    return "tooMany";
  }

  return life.model.plan.findPayer() ? mayBegin(life, asked.kind) : "unpaid";
}

const REFUSED = {
  full: "its limit had no room",
  paused: "our own ceiling had no room",
  tooMany: "what failed three times waits for tomorrow",
} as const;

/** Sets money aside for it, when there's room. Null when it's refused. */
async function ask(
  life: Life,
  { about, kind, name }: Pick<Of<"something is being made">, "about" | "kind" | "name">,
): Promise<Work | null> {
  const { plan } = life.model;
  const payer = plan.findPayer();
  const { holdId, status } = await life.world.askFor(kind, about);

  expect({ status }).toStrictEqual({ status: answerAsked(life, { about, kind }) });

  if (status === "full" || status === "paused" || status === "tooMany") {
    addOne(REFUSED[status]);
  }

  // Looking for room opens the month, also when there's none.
  if (payer && status !== "tooMany") {
    plan.openNow();
  }

  if (!payer || !holdId) {
    return null;
  }

  const work: Work = {
    about,
    began: Date.now(),
    billed: 0,
    cents: 0,
    failedOn: null,
    holdId,
    isDone: false,
    isWaiting: !AS_IT_GOES.has(kind),
    kind,
    plan: keyOf(payer),
  };

  life.works.set(name, work);
  return work;
}

export async function beginMaking(life: Life, step: Of<"something is being made">): Promise<void> {
  const { cents, kind, name } = step;
  const work = await ask(life, step);

  if (!work) {
    return;
  }

  await inTurn(cents, async (some) => {
    await life.world.spendOn(work.holdId, some);
    hearCall(life, work, some);
  });

  life.brand ??= await makeBrand();
  await life.brand.begin(name, { cents, kind });
}

/** A chat of one answer, over as soon as it began. */
export async function spendAi(life: Life, { cents, name }: Of<"use AI">): Promise<void> {
  const work = await ask(life, { about: name, kind: "chat", name });

  if (work) {
    await life.world.spendOn(work.holdId, cents);
    await life.world.end(work.holdId, { isMade: false, isTwice: false });
    hearCall(life, work, cents);
    work.isDone = true;
  }
}

/** What's made for a lesson once it's settled, or an answer that took a day, whatever became of the rest. */
export async function comeLate(
  life: Life,
  { cents, name }: Of<"another call comes">,
): Promise<void> {
  const work = life.works.get(name);

  if (work) {
    if (work.kind === "lesson" && work.isDone && !work.isWaiting) {
      addOne("a call came once its lesson was settled");
    }

    await life.world.spendOn(work.holdId, cents);
    hearCall(life, work, cents);
    await life.brand?.spend(name, cents);
  }
}

/** Once it's there it's paid, once, in the month it's settled in. */
export async function endMaking(
  life: Life,
  { isMade, isTwice, late, names }: Of<"it's there or it fails">,
): Promise<void> {
  const { model, works, world } = life;

  const ending = names.flatMap((name) => {
    const work = works.get(name);
    return work && !work.isDone && !isDead(work) ? [work] : [];
  });

  // Nothing gets made without a call.
  const made = new Set(ending.filter(({ cents }) => isMade && cents > 0));

  await Promise.all(
    ending.map(async (work) => {
      if (work.kind === "lesson" && work.cents === 0 && late === null) {
        await world.giveBack(work.holdId);
        return;
      }

      const comeToo = async () => (late === null ? null : world.spendOn(work.holdId, late));
      // Of the two at one moment, the one a lesson hears first decides who pays, so it comes just before.
      await (work.kind === "lesson" ? comeToo() : null);

      await Promise.all([
        world.end(work.holdId, { isMade: made.has(work), isTwice }),
        ...(work.kind === "lesson" ? [] : [comeToo()]),
      ]);
    }),
  );

  await inTurn(names, async (name) => {
    await life.brand?.spend(name, late ?? 0);
    await life.brand?.end(name, isMade);
  });

  if (ending.length > 1) {
    addOne("two things ended at one moment");
  }

  for (const work of ending) {
    if (late !== null) {
      hearCall(life, work, late);
    }

    if (made.has(work) && work.isWaiting) {
      const most = mostOf(life, work);

      if (work.cents > most) {
        addOne("a lesson cost all it may");
      }

      pay(life, work, Math.min(work.cents, most));
      work.isWaiting = false;
    }

    work.isDone = true;
    work.failedOn = made.has(work) || !work.isWaiting ? null : model.today;
  }
}

/** Whoever runs it may lower it, and only an owner lets it spend more. It holds from the next one that's asked for. */
export async function setLimit(life: Life, { by, cents }: Of<"set a limit">): Promise<void> {
  const { model } = life;
  // Never just what a few of them come to, or a millionth of a dollar would decide.
  const limitCents = cents === null ? null : Math.round(cents * model.plan.usdRate) + 1;

  const isSet = await press(life, {
    by,
    capability: setAiLimit,
    isSettled: false,
    run: (actor) => {
      const isMore = life.limit !== null && (limitCents === null || limitCents > life.limit);
      return isMore && actor.role !== "owns" ? "refused" : "ready";
    },
    sent: { limitCents },
  });

  if (isSet) {
    life.limit = limitCents;
    model.plan.openNow();
  }
}
