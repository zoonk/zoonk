import { MS_PER_DAY } from "@zoonk/utils/date";
import { type Random, makeRandom } from "../random-numbers";
import { payBill, refuseBill } from "./bill-moves";
import { accept, answerAsked, ban, deleteIt, joinByEmail, joinByLink } from "./join-moves";
import { type Life } from "./life";
import { checkInvoices, checkLife, checkMayPay } from "./life-check";
import { LifeModel } from "./life-model";
import { type LifeWorld, makeLifeWorld } from "./life-world";
import { bringList, moveList, undoList } from "./list-moves";
import { type Step, nameStep } from "./make-life";
import { beginMaking, endMaking, forgetDead } from "./make-moves";
import { nameFailure } from "./name-failure";
import { hearPauses, pauseCard, resumeCard } from "./pause-moves";
import { beginMade, makeStep } from "./pick-step";
import { bringBack, giveRole, sayLastDay, takeOut } from "./place-moves";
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
  spendAi,
  writePayment,
} from "./plan-moves";
import { nameIds } from "./press";
import { passMinutes, passSeconds, runJobs, setClock, wait } from "./time-moves";

export type Stripe = { client: Record<string, unknown> };

const STEPS = { from: 10, to: 30 };
const FIRST_YEAR = 2027;
const DAYS_IN_YEAR = 365;
const THREE_MONTHS = 92;
/** After every hour of the day a card can turn at. */
const NIGHT = 1439.99;

/** None of them moves its clocks, so a card's months turn at the hour it was bought. */
const ZONES = [
  "America/Phoenix",
  "America/Sao_Paulo",
  "Pacific/Honolulu",
  "Pacific/Kiritimati",
] as const;

export type Script = { since: string; steps: Step[]; timeZone: string };

/** One that isn't written yet: each step is picked by what can happen then. */
export type Unwritten = Omit<Script, "steps"> & { count: number; random: Random };

export function makeScript(seed: number): Unwritten {
  const random = makeRandom(seed);
  const days = random.between({ from: 0, to: DAYS_IN_YEAR });

  return {
    count: random.between(STEPS),
    random,
    since: new Date(Date.UTC(FIRST_YEAR, 0, 1) + days * MS_PER_DAY).toISOString().slice(0, 10),
    timeZone: random.pick(ZONES),
  };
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

/** How often each kind of step changed anything, since a life in which nothing happens is always as promised. */
export const happened = new Map<Step["what"] | "two entries became one", number>();

const addOne = (what: Step["what"] | "two entries became one") =>
  happened.set(what, (happened.get(what) ?? 0) + 1);

const stateOf = ({ lists, making, model, owed, page, unheardPause }: Life) =>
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
    [...making],
    [...owed],
    page,
    unheardPause,
  ]);

function beginLife(world: LifeWorld, since: string): Life {
  const life: Life = {
    hearPauses: () => {
      hearPauses(life);
      life.unheardPause = null;
    },
    isDirty: false,
    lists: new Map(),
    making: new Map(),
    model: new LifeModel(since),
    moveList: (name) => moveList(life, name),
    owed: new Map(),
    page: null,
    unheardPause: null,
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

    forgetDead(life);
    const { joined } = life.model;
    const before = stateOf(life);
    await act(life, step);
    forgetDead(life);

    if (stateOf(life) !== before) {
      addOne(step.what);
    }

    if (life.model.joined > joined) {
      addOne("two entries became one");
    }

    await checkLife(life);
  });

const finish = (life: Life) =>
  orSay(life, "three months later", async () => {
    await wait(life, { days: THREE_MONTHS, jobs: "on time", minute: NIGHT, what: "wait" });
    await checkLife(life);
    await runJobs(life, { isTwice: false });
    await checkInvoices(life);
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
  { stripe, written = [] }: { stripe: Stripe; written?: Step[] },
): Promise<void> {
  const { since, timeZone } = script;
  const world = await makeLifeWorld({ since, timeZone });
  stripe.client = world.fake.client;
  const life = beginLife(world, since);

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
