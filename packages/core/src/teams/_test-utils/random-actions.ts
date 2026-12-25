import { toIsoDay } from "@zoonk/utils/calendar-day";
import { expect } from "vitest";
import { after } from "./model-calendar";
import { findClosedDay, listExpected, mayEndOn } from "./model-money";
import { type ModelContract, type PlanModel } from "./plan-model";
import { CARD_CENTS, CONTRACT_CENTS, type PlanWorld } from "./plan-world";
import { type Random } from "./random-numbers";

const MICROS_PER_CENT = 10_000;
const CENTS_IN_HUNDRED = 10_000;
const AI_INSIDE_CENTS = 100;
const DAYS_AHEAD = { from: 1, to: 60 };
const DAYS_LONG = { from: 4, to: 150 };
const DAYS_TO_START = { from: -12, to: 45 };
const CENTS_OF_AI = { from: 1, to: 90 };
const HUNDREDS_AGREED = { from: 1, to: 9 };

export type Turn = {
  model: PlanModel;
  random: Random;
  /** Of the company's currency, for a dollar. */
  rate: number;
  world: PlanWorld;
};

/** Null when it makes no sense today. Otherwise what it did, for whoever reads a failure. */
type Action = (turn: Turn) => Promise<string | null>;

const agree: Action = async ({ model, random, world }) => {
  const from = after(model.today, random.between(DAYS_TO_START));
  const unit = random.pick(["everyone", "personMonth"] as const);

  const contract: ModelContract = {
    aiInside: random.pick([null, null, AI_INSIDE_CENTS]),
    aiUsed: new Map(),
    closed: new Set(),
    end: after(from, random.between(DAYS_LONG)),
    endedOn: null,
    every: random.pick([1, 3, null] as const),
    from,
    isTakenBack: false,
    name: `c${model.contracts.length}`,
    price:
      unit === "everyone"
        ? random.between(HUNDREDS_AGREED) * CENTS_IN_HUNDRED
        : random.pick([CONTRACT_CENTS, CARD_CENTS, null]),
    received: new Map(),
    unit,
  };

  const { aiInside, end, every, name, price } = contract;
  const words = `agree ${name} ${from}..${end} ${price} ${unit} every ${every} inside ${aiInside}`;
  const paidUntil = findClosedDay(model);
  const agreed = { aiInside, every, from, price, to: end, unit };
  const { status } = await world.agree(name, agreed);

  if (paidUntil && from <= paidUntil) {
    expect({ status, words }).toStrictEqual({ status: "invalid", words });

    return `${words}: refused`;
  }

  expect({ status, words }).toStrictEqual({ status: "given", words });

  model.agree(contract);
  return words;
};

/** The plan that's on, or one that didn't start yet. */
const endContract: Action = async ({ model, random, world }) => {
  const [first, ...others] = [model.getRunning(), model.getNext()].filter((one) => one !== null);

  if (!first) {
    return null;
  }

  const contract = random.pick([first, ...others]);
  const isUpcoming = contract.from > model.today;
  const lastDay = after(model.today, random.pick([0, 0, random.between(DAYS_AHEAD)]));
  const words = `end ${contract.name} on ${lastDay}`;
  const isAllowed = isUpcoming || mayEndOn(model, contract, lastDay);
  const { status } = await world.endContract(contract.name, lastDay);

  expect({ status, words }).toStrictEqual({ status: isAllowed ? "done" : "invalid", words });

  if (isUpcoming) {
    contract.isTakenBack = true;
  } else if (isAllowed) {
    contract.endedOn = lastDay;
  }

  return `${words}: ${status}`;
};

const payByCard: Action = async ({ model, world }) => {
  if (model.getPlan() !== "none") {
    return null;
  }

  await world.payByCard();

  model.card = {
    aiUsed: new Map(),
    closed: new Set(),
    end: null,
    failedOn: null,
    failsNext: false,
    from: model.today,
    isCanceled: false,
    paused: [],
  };

  model.cards.push(model.card);
  return "pay by card";
};

export const cancelCard: Action = async ({ model, world }) => {
  if (!model.card || model.card.isCanceled) {
    return null;
  }

  await world.cancelCard();
  model.card.isCanceled = true;
  return "cancel the card";
};

const keepCard: Action = async ({ model, world }) => {
  if (!model.card?.isCanceled) {
    return null;
  }

  await world.keepCard();
  model.card.isCanceled = false;
  return "keep the card";
};

const declineCard: Action = async ({ model, world }) => {
  if (!model.card || model.card.failsNext) {
    return null;
  }

  await world.declineCard();
  model.card.failsNext = true;
  return "the card fails from its next month";
};

const payFailedCard: Action = async ({ model, world }) => {
  if (!model.card?.failedOn) {
    return null;
  }

  await world.payFailedCard();
  model.card.failsNext = false;
  model.unfail(model.today);
  return "pay the month that failed";
};

/** It still has the day it ended on, unless it was closed already. */
function endToday(model: PlanModel): void {
  model.endCard(model.isPaused() ? model.today : after(model.today, 1));
}

const endCard: Action = async ({ model, world }) => {
  if (!model.card) {
    return null;
  }

  await world.endCard();
  endToday(model);
  return "end the card";
};

const stopTrying: Action = async ({ model, world }) => {
  if (!model.card?.failedOn) {
    return null;
  }

  await world.stopTrying();
  endToday(model);
  return "Stripe stops trying the card";
};

/** What Admin offers, or something it doesn't: then nothing changes. */
const receive: Action = async ({ model, random, world }) => {
  const [first, ...others] = listExpected(model).rows.filter(({ paidOn }) => !paidOn);

  if (!first) {
    return null;
  }

  const { contract: name, dueOn, kind, mayBePaid } = random.pick([first, ...others]);
  const { status } = await world.receive(name, dueOn, model.today, kind);
  const words = `receive ${kind} ${name} ${dueOn}`;

  expect({ status, words }).toStrictEqual({ status: mayBePaid ? "done" : "invalid", words });

  if (mayBePaid) {
    model.contracts.find((one) => one.name === name)?.received.set(`${kind} ${dueOn}`, model.today);
  }

  return `${words}: ${status}`;
};

const spend: Action = async ({ model, random, rate, world }) => {
  if (model.getPlan() === "none" || (!model.getRunning() && model.isPaused())) {
    return null;
  }

  const cents = random.between(CENTS_OF_AI);
  await world.spendOnAi(cents * MICROS_PER_CENT);
  model.spend(cents * rate);
  return `${cents} cents of AI`;
};

const changePeople: Action = async ({ model, random, world }) => {
  const name = random.pick(["Jo", "Kai", "Lu"]);

  if (model.isThere(name)) {
    await world.leave(name, model.today);
    model.go(name);
    return `${name} leaves`;
  }

  const last = await world.db.query.teamsPeople.findFirst({ where: { name } });

  if (last?.leftOn && toIsoDay(last.leftOn) >= model.today) {
    return null;
  }

  await world.join(name, model.today);
  model.come(name);
  return `${name} comes`;
};

export const ACTIONS: [Action, ...Action[]] = [
  agree,
  agree,
  agree,
  endContract,
  endContract,
  payByCard,
  payByCard,
  cancelCard,
  keepCard,
  declineCard,
  payFailedCard,
  endCard,
  stopTrying,
  receive,
  receive,
  spend,
  spend,
  changePeople,
  changePeople,
];
