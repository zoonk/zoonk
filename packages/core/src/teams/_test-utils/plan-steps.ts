import { safeAsync } from "@zoonk/utils/error";
import { expect } from "vitest";
import { after } from "./model-calendar";
import { listExpected, mayEndOn } from "./model-money";
import { type ModelContract } from "./model-plans";
import { type PlanCase, type Way } from "./plan-cases";
import { type PlanModel } from "./plan-model";
import { type PlanWorld } from "./plan-world";

/** Half a month more than it's paid by, so its last payment is for less than the others. */
const DAYS_LONG = { 1: 45, 3: 105, 6: 196 };

const FIXED_CENTS = 100_000;
const PERSON_CENTS = 400;
export const LIMIT_CENTS = 200;
export const FEW_CENTS = 30;
export const MICROS_PER_CENT = 10_000;

export type Turn = {
  hasFailed: boolean;
  /** When Stripe's months turn and our job runs. */
  hour: number;
  isChanged: boolean;
  isJobLate: boolean;
  /** Stripe answers nothing. */
  isSilent: boolean;
  it: PlanCase;
  model: PlanModel;
  world: PlanWorld;
};

export async function spend({ model, world }: Turn, cents: number): Promise<void> {
  if (model.isOpen() && model.getAiUsed() < LIMIT_CENTS) {
    await world.spendOnAi(cents * MICROS_PER_CENT);
    model.spend(cents);
  }
}

export function toContract(
  way: Way,
  { from, name }: { from: string; name: string },
): ModelContract {
  const { every, unit } = way === "trial" ? { every: 1 as const, unit: "everyone" as const } : way;

  const price = unit === "everyone" ? FIXED_CENTS : PERSON_CENTS;

  return {
    aiInside: way !== "trial" && way.hasAi ? FEW_CENTS : null,
    aiUsed: new Map(),
    closed: new Set(),
    end: after(from, DAYS_LONG[every ?? 1]),
    endedOn: null,
    every,
    from,
    isTakenBack: false,
    name,
    price: way === "trial" ? null : price,
    received: new Map(),
    unit,
  };
}

export async function agree({ model, world }: Turn, contract: ModelContract): Promise<void> {
  const { aiInside, end, every, from, name, price, unit } = contract;
  const isRefused = from < model.getFirstStart();

  await expect(
    world.agree(name, { aiInside, every, from, price, to: end, unit }),
  ).resolves.toMatchObject({ status: isRefused ? "invalid" : "given" });

  if (!isRefused) {
    model.agree(contract);
  }
}

/** What's paid early shows, whether its plan starts or not. */
export async function payFirst({ model, world }: Turn, name: string): Promise<void> {
  const first = listExpected(model).rows.find((row) => row.contract === name && row.mayBePaid);

  if (first) {
    await expect(world.receive(name, first.dueOn, model.today)).resolves.toMatchObject({
      status: "done",
    });

    model.contracts
      .find((contract) => contract.name === name)
      ?.received.set(`${first.kind} ${first.dueOn}`, model.today);
  }
}

export async function payByCard({ model, world }: Turn): Promise<void> {
  const { error } = await safeAsync(() => world.payByCard());
  model.payByCard({ isHeard: !error });

  // Of one we didn't know, every other one of theirs is read too.
  if (!error) {
    model.hear();
  }
}

/** True when it did, and then it read what Stripe says too. */
export async function cancelCard({ model, world }: Turn): Promise<boolean> {
  const { data } = await safeAsync(world.cancelCard);

  if (data?.status !== "done") {
    return false;
  }

  model.hear();
  model.cancelCard();
  return true;
}

/** As `cancelCard`. */
export async function keepCard({ model, world }: Turn): Promise<boolean> {
  const { data } = await safeAsync(world.keepCard);

  if (data?.status !== "done") {
    return false;
  }

  model.hear();
  model.keepCard();
  return true;
}

/** Refused while a contract runs or waits, which is our team's to end. */
async function close({ model, world }: Turn): Promise<void> {
  const { status } = await world.close();
  const isAllowed = !model.getRunning() && !model.getNext();

  expect(status).toBe(isAllowed ? "ready" : "refused");

  if (isAllowed) {
    model.close();
  }
}

async function open({ model, world }: Turn): Promise<void> {
  await expect(world.open()).resolves.toMatchObject({ status: "ready" });

  model.open();
}

export async function endPlan(
  { model, world }: Turn,
  { contract, lastDay }: { contract: ModelContract; lastDay: string },
): Promise<void> {
  const isUpcoming = contract.from > model.today;
  const isAllowed = isUpcoming || mayEndOn(model, contract, lastDay);

  await expect(world.endContract(contract.name, lastDay)).resolves.toMatchObject({
    status: isAllowed ? "done" : "invalid",
  });

  if (isUpcoming) {
    contract.isTakenBack = true;
  } else if (isAllowed) {
    contract.endedOn = lastDay;
  }
}

/** Closing ended the page too, so it buys nothing, whether or not Stripe heard that it closed. */
async function payOnOldPage({ model, world }: Turn, openedAt: Date): Promise<void> {
  const { error } = await safeAsync(() => world.payByCard(openedAt));
  model.payByCard({ isHeard: !error, isOldPage: true });

  if (!error) {
    model.hear();
  }
}

/** Closed for good, or opened again, and somebody can pay on a page left open in between. */
export async function closeAndOpen(turn: Turn, change: string): Promise<void> {
  const openedAt = new Date();
  await close(turn);

  if (change === "close") {
    return;
  }

  if (change === "close, pay on an old page and open again") {
    await payByCard(turn);
  }

  await open(turn);

  if (change === "close, open again and pay on an old page") {
    await payOnOldPage(turn, openedAt);
  }
}

/** Another day, before Stripe heard of the first time: every plan ended then, so it changes nothing. */
export async function closeAgain(turn: Turn): Promise<void> {
  await close(turn);
  await open(turn);
}
