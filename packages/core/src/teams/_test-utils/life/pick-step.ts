import { type Random } from "../random-numbers";
import { toKinds } from "./kinds";
import { type Life } from "./life";
import { MAKERS, type Made, type Step } from "./make-life";
import { mayHappen } from "./may-happen";
import { FIFTHS, LEANINGS, ONE_IN_SEVEN } from "./picks";

const KINDS = toKinds(MAKERS);

export const beginMade = ({ life, random }: { life: Life; random: Random }): Made => ({
  last: "Ada",
  leanings: Object.fromEntries(KINDS.map((what) => [what, random.pick(LEANINGS)])),
  life,
  lists: 0,
  names: [],
  random,
  steps: 0,
});

/** How often, beside one another. */
const OFTEN: Partial<Record<Step["what"], number>> = {
  "Stripe can't charge a last bill": 8,
  "Stripe stops trying": 5,
  "a last bill is paid": 12,
  "accept an invitation": 2,
  "add a card": 8,
  "agree on a contract": 3,
  "answer who asked": 4,
  "bring a list": 3,
  "bring back": 3,
  "change a role": 3,
  "end a contract": 2,
  "join by a link": 2,
  "keep the card": 6,
  "open a payment page": 2,
  "open again": 6,
  "pay on the open page": 3,
  "pay the month that failed": 8,
  "resume the card in Stripe": 6,
  "say their last day": 4,
  "take out": 3,
  "the card fails from its next month": 3,
  "undo a list": 2,
  "use AI": 2,
  "write down a payment": 4,
};

/** The kind of step that comes next: time passes two times in five, and mostly it's something that can happen now. */
function pickKind({ leanings, life, random }: Made): Step["what"] {
  if (random.between(FIFTHS) < 2) {
    return "wait";
  }

  const isOdd = random.between(ONE_IN_SEVEN) === 0;

  const [first = "wait", ...others] = KINDS.filter(
    (what) => isOdd || mayHappen(life, what),
  ).flatMap((what) =>
    Array.from({ length: (OFTEN[what] ?? 1) * (isOdd ? 1 : (leanings[what] ?? 1)) }, () => what),
  );

  return random.pick([first, ...others]);
}

/** What happens next, as data that says it all: it can happen again without what came before it. */
export function makeStep(made: Made): Step {
  made.steps += 1;
  // Nothing is there to change before somebody comes.
  const step = MAKERS[made.steps === 1 ? "bring a list" : pickKind(made)](made);

  if ("who" in step) {
    made.last = step.who;
  }

  return step;
}
