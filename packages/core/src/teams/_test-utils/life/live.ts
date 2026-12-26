import { type Random, makeRandom } from "../random-numbers";
import { payBill, refuseBill } from "./bill-moves";
import { addOne } from "./happened";
import { accept, answerAsked, ban, deleteIt, joinByEmail, joinByLink, sayOne } from "./join-moves";
import { type Life, type Outside } from "./life";
import { checkInvoices, checkLife, checkMayPay } from "./life-check";
import { LifeModel } from "./life-model";
import { type LifeWorld, makeLifeWorld } from "./life-world";
import { bringList, moveList, undoList } from "./list-moves";
import { type Step, nameStep } from "./make-life";
import { beginMaking, comeLate, endMaking, setLimit, spendAi } from "./make-moves";
import { nameFailure } from "./name-failure";
import { checkPeopleBills } from "./page-check";
import { hearPauses, pauseCard, resumeCard } from "./pause-moves";
import { beginMade, makeStep } from "./pick-step";
import { bringBack, giveRole, sayLastDay, takeOut } from "./place-moves";
import { type Beginning, COUNTRIES, pickBeginning } from "./places";
import {
  addCard,
  agree,
  changeCard,
  close,
  endContract,
  openIt,
  openPage,
  payInVain,
  payOnPage,
  writePayment,
} from "./plan-moves";
import { nameIds } from "./press";
import { passMinutes, passSeconds, runJobs, setClock, wait } from "./time-moves";

const STEPS = { from: 10, to: 30 };
const THREE_MONTHS = 92;
/** After every hour of the day a card can turn at. */
const NIGHT = 1439.99;

/** One without a country is in the US, as all were at first. */
export type Script = Omit<Beginning, "country"> & { country?: Beginning["country"]; steps: Step[] };

/** One that isn't written yet: each step is picked by what can happen then. */
export type Unwritten = Omit<Script, "steps"> & { count: number; random: Random };

export function makeScript(seed: number): Unwritten {
  const random = makeRandom(seed);
  return { count: random.between(STEPS), random, ...pickBeginning(random) };
}

type Acts = {
  [What in Step["what"]]: (life: Life, step: Extract<Step, { what: What }>) => Promise<unknown>;
};

const ACTS: Acts = {
  "Stripe can't charge a last bill": refuseBill,
  "Stripe stops trying": changeCard,
  "a last bill is paid": payBill,
  "accept an invitation": accept,
  "add a card": addCard,
  "agree on a contract": agree,
  "another call comes": comeLate,
  "answer who asked": answerAsked,
  ban,
  "bring a list": bringList,
  "bring back": bringBack,
  "cancel the card": changeCard,
  "change a role": giveRole,
  close,
  "delete an account": deleteIt,
  "end a contract": endContract,
  "it's there or it fails": endMaking,
  "join by a link": joinByLink,
  "join by their email": joinByEmail,
  "keep the card": changeCard,
  "open a payment page": openPage,
  "open again": openIt,
  "our jobs run": runJobs,
  "pause the card in Stripe": pauseCard,
  "pay in vain": payInVain,
  "pay on the open page": payOnPage,
  "pay the month that failed": changeCard,
  "resume the card in Stripe": resumeCard,
  "say their last day": sayLastDay,
  "say two are one": sayOne,
  "set a limit": setLimit,
  "something is being made": beginMaking,
  "take out": takeOut,
  "the card fails from its next month": changeCard,
  "undo a list": undoList,
  "use AI": spendAi,
  wait,
  "write down a payment": writePayment,
};

function act<What extends Step["what"]>(
  life: Life,
  step: Extract<Step, { what: What }>,
): Promise<unknown> {
  const run = ACTS[step.what];
  return run(life, step);
}

const PAYS = new Set<Step["what"]>(["add a card", "pay in vain", "pay on the open page"]);

const stateOf = ({ limit, lists, model, owed, page, unheardPause, works }: Life) =>
  JSON.stringify([
    model.places,
    model.lists,
    model.plan.cards,
    model.plan.contracts.map((one) => [one, [...one.received], [...one.aiUsed]]),
    model.plan.cards.map(({ aiUsed }) => [...aiUsed]),
    model.plan.bought,
    model.plan.isClosed,
    [...model.accounts],
    [...lists],
    [...works],
    limit,
    [...owed],
    page,
    unheardPause,
  ]);

function beginLife(
  { country = "US", since }: Pick<Script, "country" | "since">,
  { outside, world }: { outside: Outside; world: LifeWorld },
): Life {
  const life: Life = {
    brand: null,
    country,
    hasCeiling: true,
    hearPauses: () => {
      hearPauses(life);
      life.unheardPause = null;
    },
    isDirty: false,
    limit: null,
    lists: new Map(),
    model: new LifeModel(since, COUNTRIES[country].person),
    moveList: (name) => moveList(life, name),
    outside,
    owed: new Map(),
    page: null,
    ratedOn: since,
    unheardPause: null,
    works: new Map(),
    world,
  };

  return life;
}

async function orSay(life: Life, name: string, run: () => Promise<void>): Promise<void> {
  try {
    await run();
  } catch (error) {
    throw new Error(`${name}, on ${life.model.today}:\n${nameFailure(error)}`, { cause: error });
  }
}

const through = (life: Life, step: Step) =>
  orSay(life, nameStep(step), async () => {
    if (step.what !== "wait") {
      // Our job looks each hour, so it's the first to know of a pause nobody told us of.
      if (life.unheardPause && step.what !== "resume the card in Stripe") {
        passMinutes(life);
        await runJobs(life, { isTwice: false });
      }

      life.isDirty = true;
      passMinutes(life);

      if (PAYS.has(step.what)) {
        passSeconds(life);
      }
    }

    const { joined } = life.model;
    const before = stateOf(life);
    await act(life, step);

    if (stateOf(life) !== before) {
      addOne(step.what);
    }

    await checkLife(life);
    await life.brand?.check();

    if (life.model.joined > joined) {
      addOne("two entries became one");
      await checkPeopleBills(life);
    }
  });

const finish = (life: Life) =>
  orSay(life, "three months later", async () => {
    await wait(life, { days: THREE_MONTHS, jobs: "on time", minute: NIGHT, what: "wait" });
    await checkLife(life);
    await runJobs(life, { isTwice: false });
    await checkInvoices(life);
    await checkPeopleBills(life);
    await checkMayPay(life);
  });

const again = (steps: readonly Step[]) => steps.map((step) => () => step);

/** Each picks its step only once the one before happened. */
function makeUp({ count, random }: Unwritten, life: Life): (() => Step)[] {
  const made = beginMade({ life, random });
  return Array.from({ length: count }, () => () => makeStep(made));
}

/**
 * Lives it, and compares after each step. It throws at the first that isn't as promised, and says where. `written` has
 * each step before it happens, so what failed can be lived again.
 */
export async function live(
  script: Script | Unwritten,
  { outside, written = [] }: { outside: Outside; written?: Step[] },
): Promise<void> {
  const { country = "US", since, timeZone } = script;
  const world = await makeLifeWorld({ country, since, timeZone });
  outside.client = world.fake.client;
  const life = beginLife(script, { outside, world });

  try {
    await nameIds(life);
    setClock(life, life.model.minute);

    for (const pick of "steps" in script ? again(script.steps) : makeUp(script, life)) {
      const step = pick();
      written.push(step);
      // oxlint-disable-next-line no-await-in-loop -- One thing after the other.
      await through(life, step);
    }

    await finish(life);
  } finally {
    // Ours look at every company there is, so each life would slow down the next.
    await world.forget();
  }
}
