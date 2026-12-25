import { toIsoDay } from "@zoonk/utils/calendar-day";
import { expect } from "vitest";
import { PAY_EVERY_MONTHS } from "../../contracts/contract-terms";
import { after } from "./model-calendar";
import { listExpected, mayEndOn } from "./model-money";
import { type ModelContract } from "./model-plans";
import { type PlanModel } from "./plan-model";
import { CARD_CENTS, type PlanWorld } from "./plan-world";
import { type Random } from "./random-numbers";
import { CONTRACT_CENTS } from "./sent-contract";

const MICROS_PER_CENT = 10_000;
const CENTS_IN_HUNDRED = 10_000;
const AI_INSIDE_CENTS = 100;
const PAY_EVERY = [...PAY_EVERY_MONTHS, null] as const;
const DAYS_AHEAD = { from: 1, to: 60 };
const DAYS_LONG = { from: 4, to: 150 };
const DAYS_TO_START = { from: -2, to: 45 };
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
    every: random.pick(PAY_EVERY),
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
  const agreed = { aiInside, every, from, price, to: end, unit };
  const { status } = await world.agree(name, agreed);

  if (from < model.getFirstStart()) {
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

/** Also while a contract or another card runs, on a page that was open since before it. */
const payByCard: Action = async ({ model, world }) => {
  await world.payByCard();
  model.payByCard();
  return "pay by card";
};

export const cancelCard: Action = async ({ model, world }) => {
  if (!model.card || model.card.isCanceled || model.card.isEnded) {
    return null;
  }

  await world.cancelCard();
  model.cancelCard();
  return "cancel the card";
};

const keepCard: Action = async ({ model, world }) => {
  if (!model.card?.isCanceled || model.card.isEnded) {
    return null;
  }

  await world.keepCard();
  model.keepCard();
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

/** For good, or until it opens again, and somebody can pay on a page left open in between. */
const closeCompany: Action = async ({ model, random, world }) => {
  const { status } = await world.close();
  const isAllowed = !model.getRunning() && !model.getNext();

  expect(status).toBe(isAllowed ? "ready" : "refused");

  if (!isAllowed) {
    return "close: refused";
  }

  model.close();
  const isPaid = random.pick([true, false]);

  if (isPaid) {
    await world.payByCard();
    model.payByCard();
  }

  await world.open();
  model.open();
  return isPaid ? "close, pay, and open again" : "close and open again";
};

const stopTrying: Action = async ({ model, world }) => {
  if (!model.card?.failedOn) {
    return null;
  }

  await world.stopTrying();
  model.endToday();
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
  if (!model.isOpen()) {
    return null;
  }

  const cents = random.between(CENTS_OF_AI);
  await world.spendOnAi(cents * MICROS_PER_CENT);
  model.spend(cents * rate);
  return `${cents} cents of AI`;
};

const changePeople: Action = async ({ model, random, world }) => {
  if (model.hasClosedToday()) {
    return null;
  }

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
  closeCompany,
  stopTrying,
  receive,
  receive,
  spend,
  spend,
  changePeople,
  changePeople,
];
