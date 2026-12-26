import { listExpected } from "../model-money";
import { type Life } from "./life";
import { listGoing } from "./life-money";
import { type Step } from "./make-life";
import { mayPause } from "./pause-moves";
import { mayPay } from "./plan-moves";

/** Each sets money aside, and a company that never paid has only so much. */
const MOST_MAKING = 3;

const always = () => true;
const isOpen = ({ model }: Life) => !model.plan.isClosed;
const hasFailed = ({ model }: Life) => Boolean(model.plan.card?.failedOn);

/** A card that isn't over, paused, or on its way out. */
const hasCard = ({ model: { plan }, unheardPause }: Life) =>
  Boolean(plan.card?.isHeard && !plan.card.isEnded && !plan.card.pausedOn && !unheardPause);

/** Whether a step of that kind can do anything now. What it can't is tried now and then all the same. */
const MAY: Record<Step["what"], (life: Life) => boolean> = {
  "Stripe can't charge a last bill": ({ owed, world }) =>
    world.listLastBills().some(({ id }) => !owed.has(id)),
  "Stripe stops trying": hasFailed,
  "a last bill is paid": ({ owed }) =>
    [...owed.values()].some(({ isKnown, months }) => isKnown && months.length > 0),
  "accept an invitation": ({ model }) =>
    model.places.some(
      (place) => model.isHere(place) && place.isYes && !place.account && place.email,
    ),
  "add a card": mayPay,
  "agree on a contract": isOpen,
  "another call comes": ({ works }) => works.size > 0,
  "answer who asked": ({ model }) =>
    model.places.some((place) => model.isHere(place) && !place.isYes),
  ban: always,
  "bring a list": isOpen,
  "bring back": ({ model }) => model.places.some(({ id, isOut }) => isOut && id !== "undone"),
  "cancel the card": (life) => hasCard(life) && !life.model.plan.card?.isCanceled,
  "change a role": always,
  close: ({ model: { plan } }) => !plan.isClosed && !plan.getRunning() && !plan.getNext(),
  "delete an account": always,
  "end a contract": ({ model: { plan } }) => Boolean(plan.getRunning() ?? plan.getNext()),
  "it's there or it fails": (life) => listGoing(life).length > 0,
  "join by a link": isOpen,
  "join by their email": always,
  "keep the card": (life) => hasCard(life) && Boolean(life.model.plan.card?.isCanceled),
  "open a payment page": mayPay,
  "open again": ({ model }) => model.plan.isClosed,
  "our jobs run": ({ isDirty }) => isDirty,
  "pause the card in Stripe": mayPause,
  "pay in vain": mayPay,
  "pay on the open page": ({ page }) => page !== null,
  "pay the month that failed": hasFailed,
  "resume the card in Stripe": ({ model, unheardPause }) =>
    Boolean(model.plan.card?.pausedOn ?? unheardPause),
  "say their last day": always,
  "say two are one": ({ model }) =>
    [true, false].every((hasAccount) => model.listLetIn({ hasAccount }).length > 0),
  "set a limit": ({ model }) => model.plan.isOpen(),
  "something is being made": (life) =>
    life.model.plan.findPayer() !== null && listGoing(life).length < MOST_MAKING,
  "take out": always,
  "the card fails from its next month": (life) => hasCard(life) && !life.model.plan.card?.failsNext,
  "undo a list": ({ model }) => model.lists.some(({ isUndone }) => !isUndone),
  "use AI": ({ model }) => model.plan.isOpen(),
  wait: always,
  "write down a payment": ({ model }) => listExpected(model.plan).rows.length > 0,
};

export const mayHappen = (life: Life, what: Step["what"]): boolean => MAY[what](life);
