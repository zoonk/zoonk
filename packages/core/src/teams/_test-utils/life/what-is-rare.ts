import { type Script } from "./live";
import { type Step } from "./make-life";

const COST = 20;
/** More than half of what a company may use before its first bill is paid. */
const DEAR = 3000;
const MONTH = 31;
const MORNING = 600;

const make = (name: string, about: "one" | "other", kind: "chat" | "lesson"): Step => ({
  about,
  cents: [COST],
  kind,
  name,
  what: "something is being made",
});

const end = (name: string, isMade: boolean): Step => ({
  isMade,
  isTwice: false,
  late: null,
  names: [name],
  what: "it's there or it fails",
});

const pass = (days: number): Step => ({ days, jobs: "on time", minute: MORNING, what: "wait" });

const THREE_FAIL = [1, 2, 3].flatMap((index) => [
  make(`m${index}`, "one", "lesson"),
  end(`m${index}`, false),
]);

const bring = (isLate: boolean): Step => ({
  by: "Ada",
  isLate,
  left: [],
  list: "L1",
  moved: [],
  people: [{ email: true, first: null, name: "Cy Qaa" }],
  what: "bring a list",
});

const PAYS: Script = {
  since: "2027-05-03",
  steps: [
    bring(false),
    { isHeard: true, what: "add a card" },
    { what: "cancel the card" },
    { what: "keep the card" },
    ...THREE_FAIL,
    make("m4", "one", "lesson"),
    make("m5", "other", "lesson"),
    end("m5", true),
    { cents: COST, name: "m5", what: "another call comes" },
    { isHeard: true, what: "pause the card in Stripe" },
    { isHeard: true, isRestart: false, what: "resume the card in Stripe" },
    { what: "the card fails from its next month" },
    pass(MONTH + 2),
    { what: "pay the month that failed" },
    make("m6", "one", "chat"),
    { what: "the card fails from its next month" },
    pass(MONTH),
    { what: "Stripe stops trying" },
    pass(2),
    { cents: COST, name: "m6", what: "another call comes" },
    { isHeard: true, isWrittenOff: false, what: "Stripe can't charge a last bill" },
    { isHeard: true, what: "a last bill is paid" },
    {
      aiInside: null,
      every: 1,
      from: 0,
      long: MONTH,
      name: "c1",
      price: 500,
      unit: "personMonth",
      what: "agree on a contract",
    },
    pass(MONTH),
    pass(2),
    { isUndo: false, pick: 0, what: "write down a payment" },
  ],
  timeZone: "America/New_York",
};

const NEVER_PAID: Script = {
  since: "2027-05-03",
  steps: [
    bring(true),
    { isTwice: false, what: "our jobs run" },
    { what: "pay in vain" },
    { isHeard: true, what: "add a card" },
    make("m1", "one", "lesson"),
    make("m2", "other", "lesson"),
    {
      isMade: true,
      isTwice: false,
      late: null,
      names: ["m1", "m2"],
      what: "it's there or it fails",
    },
    { cents: DEAR, name: "m3", what: "use AI" },
    { cents: DEAR, name: "m4", what: "use AI" },
    make("m5", "one", "lesson"),
    { days: MONTH + 2, jobs: "cut", minute: MORNING + 10, what: "wait" },
  ],
  timeZone: "America/New_York",
};

/** What comes of one random life in twenty or fewer, so each run has it without living until one does. */
export const WHAT_IS_RARE = [
  { name: "once it pays", script: PAYS },
  { name: "before its first bill is paid", script: NEVER_PAID },
];
