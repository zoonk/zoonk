import { PAY_EVERY_MONTHS } from "../../../contracts/contract-terms";
import { before } from "../model-calendar";
import { type Random } from "../random-numbers";
import { CONTRACT_CENTS } from "../sent-contract";
import { type BillStep } from "./bill-moves";
import { type Life } from "./life";
import { CAN_TIRE, type MakeStep } from "./make-moves";
import { type PeopleStep } from "./people-steps";
import {
  ABOUT,
  AI_INSIDE,
  CARD_CENTS,
  CENTS_OF_AI,
  COSTS,
  DAY,
  DAYS_AROUND,
  DAYS_LONG,
  DAYS_TO_END,
  DAYS_TO_START,
  DAYS_TO_WAIT,
  FIRST_DAYS,
  FIXED_CENTS,
  JOBS,
  KINDS_OF_WORK,
  LIMITS,
  LONG_WAITS,
  MINUTES,
  MOST_AT_ONCE,
  OF_PAYMENTS,
  SHORT_WAITS,
  SLOW_WAITS,
} from "./picks";
import { type PlanStep } from "./plan-moves";
import { type TimeStep } from "./time-moves";
import {
  canAccept,
  newName,
  oneOf,
  placesOf,
  several,
  whoIsHere,
  whoIsListedAgain,
  whoJoinedAlone,
  whoJoins,
  whoMay,
} from "./who-does";
import { isDead } from "./work";

export type Step = BillStep | MakeStep | PeopleStep | PlanStep | TimeStep;

export type Made = {
  life: Life;
  lists: number;
  /** Everybody's name so far, on a list or as they typed it. */
  names: string[];
  /** Whoever something happened to last, since what goes wrong often takes several things of one person. */
  last: string;
  /** What the steps so far lead to, for as long as nobody did it. */
  leadsTo: readonly Step["what"][];
  /**
   * `hurry`: what our AI makes is there or fails at once, and what failed is asked for again. `months`: they go by
   * between one thing and the next. What goes wrong often takes one or the other.
   */
  pace: "any" | "hurry" | "months";
  random: Random;
  steps: number;
  /** What most of this life is about, since what goes wrong often takes many steps of one kind. */
  subject: readonly Step["what"][];
};

const isFailing = ({ model: { plan } }: Life) =>
  plan.card?.failsNext === true && !plan.card.failedOn;

/** A card that fails does so once its month turns, and what's being made is there or dead within a day. */
function listWaits({ life, pace }: Made) {
  if (listGoing(life).length > 0) {
    return SHORT_WAITS;
  }

  if (pace === "months") {
    return SLOW_WAITS;
  }

  return isFailing(life) ? ([...DAYS_TO_WAIT, ...LONG_WAITS] as const) : DAYS_TO_WAIT;
}

export const listGoing = ({ works }: Life) =>
  [...works].flatMap(([name, work]) => (work.isDone || isDead(work) ? [] : [name]));

/** What failed today or yesterday, which somebody asks for again. */
export const listFailed = ({ model: { today }, works }: Life) =>
  [...works.values()].filter(
    ({ failedOn, kind }) => failedOn !== null && failedOn >= before(today) && CAN_TIRE.has(kind),
  );

/** One of every kind of thing that can happen, with what it needs picked. */
export const MAKERS: Record<Step["what"], (made: Made) => Step> = {
  "Stripe can't charge a last bill": ({ random }) => ({
    isHeard: random.pick([true, false]),
    isWrittenOff: random.pick([true, false]),
    what: "Stripe can't charge a last bill",
  }),
  "Stripe stops trying": () => ({ what: "Stripe stops trying" }),
  "a last bill is paid": ({ random }) => ({
    isHeard: random.pick([true, false]),
    what: "a last bill is paid",
  }),
  "accept an invitation": (made) => ({
    name: oneOf(
      made,
      placesOf(made, (place) => canAccept(made.life.model, place)),
    ),
    what: "accept an invitation",
  }),
  "add a card": ({ random }) => ({ isHeard: random.pick([true, true, false]), what: "add a card" }),
  "agree on a contract": ({ random, steps }) => {
    const unit = random.pick(["personMonth", "personMonth", "everyone"] as const);

    return {
      aiInside: random.pick(AI_INSIDE),
      every: random.pick([...PAY_EVERY_MONTHS, null] as const),
      from: random.pick(DAYS_TO_START),
      long: random.pick(DAYS_LONG),
      name: `c${steps}`,
      price:
        unit === "everyone"
          ? FIXED_CENTS
          : random.pick([CONTRACT_CENTS, CARD_CENTS, null] as const),
      unit,
      what: "agree on a contract",
    };
  },
  "another call comes": ({ life, random }) => ({
    cents: random.between(CENTS_OF_AI),
    name: random.pick(["none", ...life.works.keys(), ...life.works.keys()]),
    what: "another call comes",
  }),
  "answer who asked": (made) => ({
    by: whoMay(made),
    isYes: made.random.pick([true, true, true, false]),
    names: several(
      made,
      placesOf(made, (place) => made.life.model.isHere(place) && !place.isYes),
    ),
    what: "answer who asked",
  }),
  ban: (made) => ({
    isBanned: made.random.pick([true, false]),
    name: oneOf(made, [...made.life.model.accounts.keys()]),
    what: "ban",
  }),
  "bring a list": (made) => {
    const { life, random } = made;
    const { model } = life;
    const listed = placesOf(made, (place) => model.isHere(place) && place.number !== null);
    const [isMoving, isLeaving] = [random.pick([true, false]), random.pick([true, false])];

    const joined = [...whoJoinedAlone(made), ...whoIsListedAgain(made)];
    const count = random.between({ from: Math.min(1, joined.length), to: MOST_AT_ONCE });

    const people = Array.from({ length: count }, () => {
      const known = joined.shift();

      return {
        email: known !== undefined || random.pick([true, true, false]),
        first: random.pick(FIRST_DAYS),
        name: known ?? newName(made),
      };
    });

    made.lists += 1;

    return {
      by: whoMay(made),
      isLate: random.pick([true, false, false, false]),
      left: isLeaving ? several(made, listed) : [],
      list: `L${made.lists}`,
      moved: isMoving ? [{ first: random.pick(DAYS_AROUND), name: oneOf(made, listed) }] : [],
      people,
      what: "bring a list",
    };
  },
  "bring back": (made) => ({
    by: whoMay(made),
    what: "bring back",
    who: oneOf(
      made,
      placesOf(made, ({ id, isOut }) => isOut && id !== "undone"),
    ),
  }),
  "cancel the card": () => ({ what: "cancel the card" }),
  "change a role": (made) => ({
    by: whoMay(made, "owns"),
    role: made.random.pick(["learns", "writes", "runs", "runs", "owns"] as const),
    what: "change a role",
    // Whoever has an account can act with it, so theirs matters most.
    who: oneOf(
      made,
      placesOf(made, (place) => made.life.model.isHere(place) && place.account !== null),
    ),
  }),
  close: (made) => ({ by: whoMay(made, "owns"), what: "close" }),
  "delete an account": (made) => ({
    how: made.random.pick(["works", "works", "loses what comes after it", "fails"] as const),
    name: oneOf(made, [
      ...placesOf(made, (place) => made.life.model.mayAct(place, "runs")).flatMap(
        (name) => made.life.model.get(name)?.account ?? [],
      ),
      ...made.life.model.accounts.keys(),
    ]),
    what: "delete an account",
  }),
  "end a contract": ({ random }) => ({
    isNext: random.pick([true, false, false]),
    lastDay: random.pick(DAYS_TO_END),
    what: "end a contract",
  }),
  "it's there or it fails": ({ life, random }) => ({
    // What fails goes on failing.
    isMade: random.pick(
      listFailed(life).length > 0 ? [true, false, false, false] : [true, true, false],
    ),
    isTwice: random.pick([true, false]),
    late: random.pick([null, null, random.between(CENTS_OF_AI)]),
    names: listGoing(life).slice(-random.between({ from: 1, to: 2 })),
    what: "it's there or it fails",
  }),
  "join by a link": (made) => ({
    by: whoMay(made),
    name: whoJoins(made),
    typed: newName(made),
    what: "join by a link",
  }),
  "join by their email": (made) => ({
    name: whoJoins(made),
    typed: newName(made),
    what: "join by their email",
  }),
  "keep the card": () => ({ what: "keep the card" }),
  "open a payment page": () => ({ what: "open a payment page" }),
  "open again": (made) => ({ by: whoMay(made, "owns"), what: "open again" }),
  "our jobs run": ({ random }) => ({ isTwice: random.pick([true, false]), what: "our jobs run" }),
  "pause the card in Stripe": ({ random }) => ({
    isHeard: random.pick([true, false]),
    what: "pause the card in Stripe",
  }),
  "pay in vain": () => ({ what: "pay in vain" }),
  "pay on the open page": () => ({ what: "pay on the open page" }),
  "pay the month that failed": () => ({ what: "pay the month that failed" }),
  "resume the card in Stripe": ({ random }) => ({
    isHeard: random.pick([true, false]),
    isRestart: random.pick([true, false]),
    what: "resume the card in Stripe",
  }),
  "say their last day": (made) => ({
    by: whoMay(made),
    day: made.random.pick([null, ...DAYS_AROUND]),
    what: "say their last day",
    who: whoIsHere(made),
  }),
  "say two are one": (made) => {
    const namesOf = (hasAccount: boolean) =>
      made.life.model.listLetIn({ hasAccount }).map(({ name }) => name);

    return {
      by: whoMay(made),
      listed: oneOf(made, namesOf(false)),
      what: "say two are one",
      who: oneOf(made, namesOf(true)),
    };
  },
  "set a limit": (made) => ({
    by: whoMay(made),
    cents: made.random.pick(LIMITS),
    what: "set a limit",
  }),
  "something is being made": ({ life, random, steps }) => {
    const failed = listFailed(life).at(-1);

    const asked = { about: random.pick(ABOUT), kind: random.pick(KINDS_OF_WORK) };

    const { about, kind } = failed
      ? random.pick([failed, failed, failed, failed, failed, asked])
      : asked;

    return {
      about,
      // An AI that never answered cost nothing.
      cents: Array.from({ length: random.pick([0, 1, 1, 2, MOST_AT_ONCE]) }, () =>
        random.between(random.pick([CENTS_OF_AI, ...COSTS])),
      ),
      kind,
      name: `m${steps}`,
      what: "something is being made",
    };
  },
  "take out": (made) => ({
    by: whoMay(made),
    day: made.random.pick([null, null, DAY.daysAgo, 0] as const),
    what: "take out",
    who: whoIsHere(made),
  }),
  "the card fails from its next month": () => ({ what: "the card fails from its next month" }),
  "undo a list": (made) => {
    const lists = made.life.model.lists.flatMap(({ id, isUndone }) => (isUndone ? [] : [id]));

    return {
      by: whoMay(made),
      // Mostly the one somebody just brought.
      list: made.random.pick(["none", ...lists, ...lists.slice(-1), ...lists.slice(-1)]),
      what: "undo a list",
    };
  },
  "use AI": ({ random, steps }) => ({
    cents: random.between(CENTS_OF_AI),
    name: `m${steps}`,
    what: "use AI",
  }),
  wait: (made) => ({
    days: made.random.pick(listWaits(made)),
    jobs: made.random.pick(JOBS),
    minute: made.random.pick(MINUTES),
    what: "wait",
  }),
  "write down a payment": ({ random }) => ({
    isUndo: random.pick([true, false, false]),
    pick: random.between(OF_PAYMENTS),
    what: "write down a payment",
  }),
};

export const nameStep = ({ what, ...about }: Step) =>
  Object.keys(about).length > 0 ? `${what} ${JSON.stringify(about)}` : what;
