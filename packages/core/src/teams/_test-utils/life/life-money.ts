import { getAiDollars } from "../model-ai";
import { before, total } from "../model-calendar";
import { keyOf } from "../model-plans";
import { type Life } from "./life";
import { type Work, isDead } from "./work";
import { type Kind } from "./work-world";

/** What's set aside for each before it starts, in cents of a dollar. */
const SET_ASIDE: Record<Kind, number> = {
  call: 90,
  chat: 10,
  lesson: 80,
  map: 50,
  outline: 24,
  script: 10,
  test: 40,
};

/** We charge twice what an AI costs us, in every test. */
const PRICE = 2;

/** Until its first bill is paid or our team gives it a contract, in cents: one part, and one for each who came in. */
const CEILING = { each: 200, start: 5000 };

/** While its calls wait for it to be there, all it used counts. Paid as it goes, only what's left of it does. */
function getHeld({ cents, isDone, isWaiting, kind }: Work): number {
  if (isDone) {
    return 0;
  }

  return isWaiting ? Math.max(SET_ASIDE[kind], cents) : Math.max(0, SET_ASIDE[kind] - cents);
}

const sumHeld = (works: readonly Work[]) => total(works.map((work) => getHeld(work)));

/** Everything any plan of theirs has on a bill. */
const sumBilled = ({ model: { plan } }: Life) =>
  total(
    [...plan.cards, ...plan.contracts].flatMap(({ aiDollars }) => [...(aiDollars?.values() ?? [])]),
  );

/** What an AI answered that nobody was or will be asked for, at what it cost us. */
const sumOurs = (works: readonly Work[]) =>
  total(
    works.map(({ billed, cents, isWaiting, isDone }) =>
      isWaiting && !isDone ? 0 : cents - billed,
    ),
  ) / PRICE;

type Asked = { kind: Kind; works: readonly Work[] };

/** The limit it set is for the month, and what was begun in the one before is on this one's bill too. */
function isFull({ limit, model: { plan } }: Life, { kind, works }: Asked): boolean {
  const payer = plan.findPayer();

  if (!payer || limit === null) {
    return false;
  }

  // What another plan began is never on this one's bill.
  const own = works.filter((work) => work.plan === keyOf(payer));

  return (
    limit / plan.rateOf(payer) - getAiDollars(payer, plan.today) - sumHeld(own) < SET_ASIDE[kind]
  );
}

/** What we let a company use before it paid us anything, every plan of theirs together. */
function getCeiling(life: Life, { kind, works }: Asked): { isMet: boolean; isMetTwice: boolean } {
  const came = new Set(life.model.listLetIn({ hasAccount: true }).map(({ account }) => account));
  const ceiling = CEILING.start + CEILING.each * came.size;
  const asked = sumBilled(life) + sumHeld(works) + SET_ASIDE[kind];

  return {
    isMet: life.hasCeiling && asked > ceiling,
    // What an AI answered that nobody pays for counts here alone, whatever became of its work.
    isMetTwice: life.hasCeiling && asked + sumOurs(works) > 2 * ceiling,
  };
}

/** Its own limit comes first, since that one it can raise. What died gives its part back before anything is refused. */
export function mayBegin(life: Life, kind: Kind): "full" | "held" | "paused" {
  const asked = { kind, works: [...life.works.values()] };

  if (isFull(life, asked) || getCeiling(life, asked).isMet) {
    buryDead(life);
  }

  if (isFull(life, asked)) {
    return "full";
  }

  const { isMet, isMetTwice } = getCeiling(life, asked);
  return isMet || isMetTwice ? "paused" : "held";
}

/** Our job gives up on whatever is. */
export function buryDead({ model: { today }, works }: Life): void {
  for (const work of works.values()) {
    if (isDead(work)) {
      work.isDone = true;
      work.failedOn = work.isWaiting ? today : null;
    }
  }
}

/** Asked for by name, so the same one can fail again and again. */
export const CAN_TIRE = new Set<Kind>(["lesson", "outline", "test"]);

export const listGoing = ({ works }: Life) =>
  [...works].flatMap(([name, work]) => (work.isDone || isDead(work) ? [] : [name]));

/** What failed today or yesterday, which somebody asks for again. */
export const listFailed = ({ model: { today }, works }: Life) =>
  [...works.values()].filter(
    ({ failedOn, kind }) => failedOn !== null && failedOn >= before(today) && CAN_TIRE.has(kind),
  );
