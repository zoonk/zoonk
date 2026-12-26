import { foundRow } from "@zoonk/db";
import { MS_PER_SECOND } from "@zoonk/utils/date";
import { expect } from "vitest";
import { openAgain } from "../../data/close-company";
import { after } from "../model-calendar";
import { listExpected } from "../model-money";
import { type ModelContract } from "../model-plans";
import { type Turn, cancelCard, endPlan, keepCard } from "../plan-steps";
import { type PayEvery } from "../sent-contract";
import { hearBills } from "./bill-moves";
import { type Life, saidOf, turnOf } from "./life";
import { type Said } from "./life-model";
import { buryDead } from "./life-money";

export type PlanStep =
  | {
      aiInside: number | null;
      every: PayEvery;
      from: number;
      long: number;
      name: string;
      price: number | null;
      unit: ModelContract["unit"];
      what: "agree on a contract";
    }
  | { by: string; what: "close" }
  | { by: string; what: "open again" }
  | { isHeard: boolean; what: "add a card" }
  | { isHeard: boolean; what: "pause the card in Stripe" }
  | { isHeard: boolean; isRestart: boolean; what: "resume the card in Stripe" }
  | { what: "open a payment page" }
  | { what: "pay in vain" }
  | { what: "pay on the open page" }
  | { isNext: boolean; lastDay: number; what: "end a contract" }
  | { isUndo: boolean; pick: number; what: "write down a payment" }
  | CardStep;

type CardWhat =
  | "Stripe stops trying"
  | "cancel the card"
  | "keep the card"
  | "pay the month that failed"
  | "the card fails from its next month";

/** What needs nothing but a card. */
export type CardStep = { [What in CardWhat]: { what: What } }[CardWhat];

export type Of<What extends PlanStep["what"]> = Extract<PlanStep, { what: What }>;

/** Whatever Stripe says of a card, everybody who waited comes in when it's open. */
export function hear({ model }: Life): void {
  model.plan.hear();
  model.letWaitingIn();
}

/** Stripe counts its months from this second. Each card is bought a second after the one before. */
export function startMonths({ model, world }: Life, seconds = model.plan.bought - 1): void {
  const { card } = model.plan;

  if (card) {
    const at = Math.floor(Date.now() / MS_PER_SECOND + seconds) * MS_PER_SECOND;
    card.bought ??= { at, timeZone: world.timeZone };
  }
}

/** With no plan on or waiting, which is when its owner is offered one. */
export const mayPay = ({ model }: Life) =>
  !model.plan.isClosed &&
  !model.plan.card &&
  !model.plan.getRunning() &&
  !model.plan.getNext() &&
  model.listOwners().length > 0;

/** Its owner pays on a page they opened now. */
export async function addCard(life: Life, { isHeard }: Of<"add a card">): Promise<void> {
  const { model, world } = life;

  if (!mayPay(life)) {
    return;
  }

  await (isHeard ? world.payByCard() : world.payUnheard());
  model.plan.payByCard({ isHeard });

  startMonths(life);

  if (isHeard) {
    hear(life);
  }
}

/** Whoever opens one leaves it, and comes back to it any day. */
export async function openPage(life: Life): Promise<void> {
  const { model, world } = life;

  if (mayPay(life)) {
    const at = await world.leavePage();

    // One paid that we hadn't heard of is asked for before another page opens.
    if (model.plan.cards.some(({ isHeard }) => !isHeard)) {
      // Our job does it, for this company alone.
      buryDead(life);
      hear(life);
      model.plan.runJob();
    }

    life.page = { at: foundRow(at), count: model.count };
    model.count += 1;
  }
}

/** Closing ends that page, and one that's paid anyway has no day. */
export async function payOnPage(life: Life): Promise<void> {
  const { model, page, world } = life;

  if (!page) {
    return;
  }

  await world.payByCard(page.at);
  model.plan.payByCard({ isOldPage: model.closings.some((count) => count > page.count) });

  startMonths(life);

  life.page = null;
  hear(life);
}

export async function payInVain(life: Life): Promise<void> {
  const { model, world } = life;

  if (mayPay(life)) {
    await world.payInVain();
    // It has no day, whatever becomes of it.
    model.plan.bought += 1;
    // One we don't know has us read every card of theirs.
    hear(life);
  }
}

export async function agree(
  life: Life,
  { aiInside, every, from, long, name, price, unit }: Of<"agree on a contract">,
): Promise<void> {
  const { model, world } = life;
  const { plan } = model;
  const starts = after(model.today, from);

  const contract: ModelContract = {
    aiInside: price === null ? null : aiInside,
    aiUsed: new Map(),
    closed: new Set(),
    end: after(starts, long),
    endedOn: null,
    every,
    from: starts,
    isTakenBack: false,
    name,
    price,
    received: new Map(),
    unit,
  };

  const { status } = await world.agree(name, {
    aiInside: contract.aiInside,
    every,
    from: starts,
    price,
    to: contract.end,
    unit,
  });

  // One nobody runs closes first, and a closed one takes no plan.
  model.settle();
  const isGiven = !plan.isClosed && starts >= plan.getFirstStart();

  expect({ status }).toStrictEqual({ status: isGiven ? "given" : "invalid" });

  if (isGiven) {
    // Our team knows who it is.
    life.hasCeiling = false;
    plan.agree(contract);

    // A card nobody told us of gave nobody anything, so the day is the contract's.
    if (plan.card && !plan.card.knownFrom && starts === plan.today) {
      Object.assign(plan.card, { end: plan.today, isEnded: true });
      plan.card = null;
    }

    model.letWaitingIn();
  }
}

export async function endContract(
  life: Life,
  { isNext, lastDay }: Of<"end a contract">,
): Promise<void> {
  const { plan } = life.model;
  const contract = isNext ? plan.getNext() : plan.getRunning();

  if (contract) {
    await endPlan(turnOf(life), { contract, lastDay: after(plan.today, lastDay) });
  }
}

/** What Admin offers, and Undo on one that came. */
export async function writePayment(
  { model, world }: Life,
  { isUndo, pick }: Of<"write down a payment">,
): Promise<void> {
  const rows = listExpected(model.plan).rows.filter(({ paidOn }) => Boolean(paidOn) === isUndo);
  const row = rows[pick % Math.max(1, rows.length)];

  if (!row) {
    return;
  }

  const { contract, dueOn, kind, mayBePaid } = row;
  const { status } = await world.receive(contract, dueOn, isUndo ? null : model.today, kind);

  expect({ status }).toStrictEqual({ status: isUndo || mayBePaid ? "done" : "invalid" });

  const received = model.plan.contracts.find(({ name }) => name === contract)?.received;

  if (isUndo) {
    received?.delete(`${kind} ${dueOn}`);
  } else if (mayBePaid) {
    received?.set(`${kind} ${dueOn}`, model.today);
  }
}

export async function close(life: Life, { by }: Of<"close">): Promise<void> {
  const { model, world } = life;

  if (!model.works(by)) {
    return;
  }

  const { status } = await world.closeAs(by);

  const said = model.press(by, { isSettled: false, need: "owns" }, (): Said => {
    if (model.plan.getRunning() || model.plan.getNext()) {
      return "refused";
    }

    model.close();
    return "ready";
  });

  expect({ said: saidOf({ status }) }).toStrictEqual({ said });

  // Closing runs our job at once.
  if (said === "ready") {
    hearBills(life);
    model.settleIfNeeded();
    model.plan.hear();
    model.plan.runJob();
  }
}

export async function openIt(life: Life, { by }: Of<"open again">): Promise<void> {
  const { model, world } = life;

  if (!model.works(by)) {
    return;
  }

  const { status } = await world.press(by, openAgain, {});

  const said = model.press(by, { isSettled: false, need: "owns" }, (): Said => {
    if (model.plan.isClosed) {
      model.open();
    }

    return "ready";
  });

  expect({ said: saidOf({ status }) }).toStrictEqual({ said });
}

/** One that's refused reads nothing, so whoever waits does until our job lets them in. */
async function letIn(life: Life, change: (turn: Turn) => Promise<boolean>): Promise<void> {
  if (await change(turnOf(life))) {
    hear(life);
  }
}

/** The card itself, by its owner, our team in Stripe's dashboard, or Stripe. */
export async function changeCard(life: Life, { what }: CardStep): Promise<void> {
  const { model, world } = life;
  const { plan } = model;
  const { card } = plan;

  if (!card?.isHeard || card.isEnded || !card.knownFrom) {
    return;
  }

  // While our team keeps it paused, all it can do is go on.
  if (card.pausedOn) {
    return;
  }

  if (what === "cancel the card" && !card.isCanceled) {
    await letIn(life, cancelCard);
  } else if (what === "keep the card" && card.isCanceled) {
    await letIn(life, keepCard);
  } else if (what === "the card fails from its next month" && !card.failsNext) {
    await world.declineCard();
    Object.assign(card, { failsFrom: plan.getStripeDay(), failsNext: true });
  } else if (what === "pay the month that failed" && card.failedOn) {
    await world.payFailedCard();
    card.failsNext = false;
    plan.unfail(plan.today);
    hear(life);
  } else if (what === "Stripe stops trying" && card.failedOn) {
    await world.stopTrying();
    plan.endToday();
    model.letWaitingIn();
  }
}
