import { countDaysLeft } from "../model-plans";
import { type Random } from "../random-numbers";
import { toKinds } from "./kinds";
import { type Life } from "./life";
import { listFailed, listGoing } from "./life-money";
import { MAKERS, type Made, type Step } from "./make-life";
import { isTired } from "./make-moves";
import { mayHappen } from "./may-happen";
import { FIFTHS, ONE_IN_SEVEN, ONE_IN_THREE } from "./picks";

const KINDS = toKinds(MAKERS);

type Subject = readonly Step["what"][];

const EVERYTHING: Subject = [];

/** What most of a life is about. */
const SUBJECTS: readonly [Subject, ...Subject[]] = [
  EVERYTHING,
  // Who's there.
  [
    "accept an invitation",
    "answer who asked",
    "bring a list",
    "bring back",
    "join by a link",
    "say their last day",
    "say two are one",
    "take out",
    "undo a list",
  ],
  // Who runs it.
  [
    "accept an invitation",
    "answer who asked",
    "ban",
    "change a role",
    "delete an account",
    "join by a link",
    "join by their email",
    "say their last day",
  ],
  // What our team agreed on.
  [
    "something is being made",
    "agree on a contract",
    "end a contract",
    "it's there or it fails",
    "use AI",
    "write down a payment",
  ],
  // What our AI does for it.
  [
    "something is being made",
    "add a card",
    "agree on a contract",
    "another call comes",
    "end a contract",
    "it's there or it fails",
    "set a limit",
    "use AI",
  ],
  // Its card.
  [
    "Stripe can't charge a last bill",
    "Stripe stops trying",
    "a last bill is paid",
    "add a card",
    "cancel the card",
    "close",
    "open a payment page",
    "open again",
    "pause the card in Stripe",
    "pay on the open page",
    "resume the card in Stripe",
    "the card fails from its next month",
  ],
];

const MOSTLY = 4;

const ENDS = [
  "it's there or it fails",
  "it's there or it fails",
  "it's there or it fails",
] as const;

export const beginMade = ({ life, random }: { life: Life; random: Random }): Made => ({
  last: "Ada",
  leadsTo: [],
  life,
  lists: 0,
  names: [],
  pace: random.pick(["any", "dear", "hurry", "months", "turns"] as const),
  random,
  steps: 0,
  subject: random.pick(SUBJECTS),
});

/** How often, beside one another. */
const OFTEN: Partial<Record<Step["what"], number>> = {
  "Stripe can't charge a last bill": 25,
  "Stripe stops trying": 5,
  "a last bill is paid": 80,
  "accept an invitation": 2,
  "add a card": 8,
  "agree on a contract": 3,
  "another call comes": 8,
  "answer who asked": 4,
  "bring a list": 3,
  "bring back": 3,
  "change a role": 3,
  "end a contract": 4,
  "it's there or it fails": 14,
  "join by a link": 2,
  "keep the card": 6,
  "open a payment page": 2,
  "open again": 6,
  "our jobs run": 4,
  "pay on the open page": 3,
  "pay the month that failed": 14,
  "resume the card in Stripe": 6,
  "say their last day": 4,
  "say two are one": 3,
  "set a limit": 3,
  "something is being made": 8,
  "take out": 3,
  "the card fails from its next month": 3,
  "undo a list": 2,
  "use AI": 2,
  "write down a payment": 4,
};

/** What people do about something once it's done: what it leads to, and what undoes it. */
const NEXT: Partial<Record<Step["what"], readonly Step["what"][]>> = {
  "Stripe can't charge a last bill": ["a last bill is paid"],
  "answer who asked": ["bring a list", "say two are one"],
  "bring a list": ["accept an invitation", "say two are one", "undo a list"],
  "bring back": ["take out"],
  "cancel the card": ["keep the card"],
  close: ["Stripe can't charge a last bill", "open again"],
  "join by a link": ["answer who asked", "bring a list"],
  "open a payment page": ["close", "pay on the open page"],
  "open again": ["open a payment page"],
  "pause the card in Stripe": ["resume the card in Stripe"],
  "resume the card in Stripe": ["pause the card in Stripe"],
  "say their last day": ["take out"],
  "set a limit": ["something is being made"],
  "something is being made": ["it's there or it fails"],
  "take out": ["bring back"],
  "the card fails from its next month": ["pay the month that failed"],
};

/** What somebody in a hurry does about what our AI makes. */
function hurry({ life, pace, random }: Made): Step["what"] | null {
  if ((pace !== "dear" && pace !== "hurry") || random.between(ONE_IN_SEVEN) === 0) {
    return null;
  }

  if (listGoing(life).length > 0) {
    return random.pick(["another call comes", "something is being made", ...ENDS]);
  }

  const failed = listFailed(life).at(-1);

  if (!failed || !mayHappen(life, "something is being made")) {
    return null;
  }

  return isTired(life, failed)
    ? random.pick(["wait", "wait", "something is being made"])
    : "something is being made";
}

/** With a limit set, one thing begins the evening before its month turns, and another once it did. */
function passTurn({ life, pace, random }: Made): Step["what"] | null {
  const payer = life.model.plan.findPayer();

  if (pace !== "turns" || !payer || random.between(ONE_IN_SEVEN) === 0) {
    return null;
  }

  if (life.limit === null) {
    return "set a limit";
  }

  const isEve = countDaysLeft(payer, life.model.today) === 1;
  const isGoing = listGoing(life).length > 0;

  if (isEve === isGoing) {
    return "wait";
  }

  return isEve
    ? "something is being made"
    : random.pick(["something is being made", "it's there or it fails"]);
}

/** The kind of step that comes next: time passes two times in five, and mostly it's something that can happen now. */
function pickKind(made: Made): Step["what"] {
  const { life, random, subject, leadsTo } = made;
  const hurried = hurry(made) ?? passTurn(made);

  if (hurried) {
    return hurried;
  }

  if (random.between(FIFTHS) < 2) {
    return "wait";
  }

  const [next, ...after] = leadsTo.filter((what) => mayHappen(life, what));

  if (next && random.between(ONE_IN_THREE) === 0) {
    return random.pick([next, ...after]);
  }

  const isOdd = random.between(ONE_IN_SEVEN) === 0;

  const [first = "wait", ...others] = KINDS.filter(
    (what) => isOdd || mayHappen(life, what),
  ).flatMap((what) =>
    Array.from({ length: (OFTEN[what] ?? 1) * (subject.includes(what) ? MOSTLY : 1) }, () => what),
  );

  return random.pick([first, ...others]);
}

function whoOf({ life }: Made, step: Step): string | undefined {
  if (step.what === "bring a list") {
    // Somebody who came by themselves before has two entries now.
    const twice = step.people.find(({ name }) => life.model.accounts.has(name));
    return twice?.name ?? step.moved[0]?.name ?? step.left[0];
  }

  return "who" in step ? step.who : undefined;
}

/** What happens next, as data that says it all: it can happen again without what came before it. */
export function makeStep(made: Made): Step {
  made.steps += 1;
  // Nothing is there to change before somebody comes.
  const step = MAKERS[made.steps === 1 ? "bring a list" : pickKind(made)](made);

  const next = NEXT[step.what] ?? [];
  made.leadsTo = [...made.leadsTo.filter((what) => what !== step.what), ...next];
  made.last = whoOf(made, step) ?? made.last;

  return step;
}
