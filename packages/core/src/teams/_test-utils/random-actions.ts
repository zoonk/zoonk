import { db } from "@zoonk/db";
import { toIsoDay } from "@zoonk/utils/calendar-day";
import { expect } from "vitest";
import { type Contract, type PlanModel, after } from "./plan-model";
import { CARD_CENTS, CONTRACT_CENTS, type PlanWorld } from "./plan-world";
import { type Random } from "./random-numbers";

export const MICROS_PER_CENT = 10_000;
const CENTS_IN_HUNDRED = 10_000;
const DAYS_AHEAD = { from: 1, to: 60 };
const DAYS_LONG = { from: 4, to: 150 };
const DAYS_TO_START = { from: -12, to: 45 };
const CENTS_OF_AI = { from: 1, to: 90 };
const HUNDREDS_AGREED = { from: 1, to: 9 };

export type Turn = { model: PlanModel; random: Random; received: Set<string>; world: PlanWorld };

/** Null when it makes no sense today. Otherwise what it did, for whoever reads a failure. */
type Action = (turn: Turn) => Promise<string | null>;

export const readPayments = (world: PlanWorld) =>
  db.query.contractPayments.findMany({
    where: { contract: { organizationId: world.organizationId } },
    with: { contract: { columns: { id: true } } },
  });

const agree: Action = async ({ model, random, world }) => {
  const name = `c${model.contracts.length}`;
  const from = after(model.today, random.between(DAYS_TO_START));
  const to = after(from, random.between(DAYS_LONG));
  const unit = random.pick(["everyone", "personMonth"] as const);
  const every = random.pick([1, 3, null] as const);

  const price =
    unit === "everyone"
      ? random.between(HUNDREDS_AGREED) * CENTS_IN_HUNDRED
      : random.pick([CONTRACT_CENTS, CARD_CENTS, null]);

  const words = `agree ${name} ${from}..${to} ${price} ${unit} every ${every}`;
  const result = await world.agree(name, { every, from, price, to, unit });

  if (result.status === "invalid" && result.message.startsWith("It already has a bill")) {
    return `${words}: refused`;
  }

  expect(result).toMatchObject({ status: "given" });

  const { payments } = await world.readAsked();

  const contract: Contract = {
    from,
    installments: payments.flatMap(({ cents, contract: of, dueOn }) =>
      of === name && cents !== null && unit === "everyone" ? [{ cents, dueOn }] : [],
    ),
    isGone: false,
    name,
    stop: null,
    to,
  };

  model.contracts.push(contract);

  if (from <= model.today) {
    model.begin(contract);
  }

  return words;
};

/** A plan that's on, or one that didn't start yet. */
const endContract: Action = async ({ model, random, world }) => {
  const [first, ...others] = model.contracts.filter(
    (one) => !one.isGone && (one === model.current || one.from > model.today),
  );

  if (!first) {
    return null;
  }

  const contract = random.pick([first, ...others]);
  const lastDay = after(model.today, random.pick([0, 0, random.between(DAYS_AHEAD)]));
  const words = `end ${contract.name} on ${lastDay}`;
  const { status } = await world.endContract(contract.name, lastDay);

  if (status !== "done") {
    return `${words}: ${status}`;
  }

  contract.stop = lastDay;
  contract.to = lastDay;

  if (lastDay < contract.from) {
    contract.isGone = true;
  }

  return words;
};

const payByCard: Action = async ({ model, world }) => {
  if (model.getPlan() !== "none") {
    return null;
  }

  await world.payByCard();

  model.card = {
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
  model.endCard(model.isPaused(model.today) ? model.today : after(model.today, 1));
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

const receive: Action = async ({ model, random, received, world }) => {
  const [first, ...others] = (await world.readAsked()).payments.filter(
    ({ cents, contract, dueOn }) => cents && !received.has(`${contract} ${dueOn}`),
  );

  if (!first) {
    return null;
  }

  const { contract = "", dueOn } = random.pick([first, ...others]);

  await expect(world.receive(contract, dueOn, model.today)).resolves.toStrictEqual({
    status: "done",
  });

  received.add(`${contract} ${dueOn}`);
  return `receive ${contract} ${dueOn}`;
};

const spend: Action = async ({ model, random, world }) => {
  if (model.getPlan() === "none" || (!model.current && model.isPaused(model.today))) {
    return null;
  }

  const cents = random.between(CENTS_OF_AI);
  await world.spendOnAi(cents * MICROS_PER_CENT);
  model.spentCents += cents;
  return `${cents} cents of AI`;
};

const changePeople: Action = async ({ model, random, world }) => {
  const name = random.pick(["Jo", "Kai", "Lu"]);

  const person = await world.db.query.teamsPeople.findFirst({
    where: { name },
    with: { stays: { where: { toDay: { isNull: true } } } },
  });

  if (person && person.stays.length > 0) {
    await world.leave(name, model.today);
    return `${name} leaves`;
  }

  const last = await world.db.query.teamsPeople.findFirst({ where: { name } });

  if (last?.leftOn && toIsoDay(last.leftOn) >= model.today) {
    return null;
  }

  await world.join(name, model.today);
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
];
