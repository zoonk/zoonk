import { type Script } from "./live";

/** What two calls of a lesson's run cost. */
export const COST = { check: 80, draft: 40 };
export const CALLS = [COST.draft, COST.check];

export type Step = Script["steps"][number];

const bringOne = (name: string): Step => ({
  by: "Ada",
  isLate: false,
  left: [],
  list: "L1",
  moved: [],
  people: [{ email: true, first: null, name }],
  what: "bring a list",
});

export const agreeFor = (days: number): Step => ({
  aiInside: 100,
  every: 1,
  from: 0,
  long: days,
  name: "c1",
  price: 400,
  unit: "personMonth",
  what: "agree on a contract",
});

const LESSON_PAST_MIDNIGHT: Step[] = [
  { about: "one", cents: CALLS, kind: "lesson", name: "m1", what: "something is being made" },
  { days: 1, jobs: "late", minute: 5, what: "wait" },
  { isMade: true, isTwice: true, late: null, names: ["m1"], what: "it's there or it fails" },
];

/** What a life at random found, at its shortest. Its seed lives another one as soon as a kind of step is added. */
export const ONCE_WRONG: { name: string; script: Script }[] = [
  {
    name: "a list undone while the month before is on no bill yet",
    script: {
      since: "2027-05-03",
      steps: [
        {
          by: "Ada",
          isLate: false,
          left: [],
          list: "L1",
          moved: [],
          people: [{ email: false, first: 1, name: "Fay Qaa" }],
          what: "bring a list",
        },
        { days: 1, jobs: "on time", minute: 5, what: "wait" },
        { isHeard: true, what: "add a card" },
        {
          aiInside: null,
          every: 1,
          from: 1,
          long: 100,
          name: "c4",
          price: 500,
          unit: "personMonth",
          what: "agree on a contract",
        },
        { days: 1, jobs: "late", minute: 600, what: "wait" },
        { by: "Ada", list: "L1", what: "undo a list" },
      ],
      timeZone: "America/Phoenix",
    },
  },
  {
    name: "a second card beside one that Stripe ends later that day",
    script: {
      since: "2027-07-18",
      steps: [
        { what: "open a payment page" },
        { isHeard: true, what: "add a card" },
        { what: "the card fails from its next month" },
        { days: 31, jobs: "on time", minute: 840, what: "wait" },
        { days: 31, jobs: "on time", minute: 840, what: "wait" },
        { what: "pay on the open page" },
        { what: "Stripe stops trying" },
      ],
      timeZone: "Pacific/Honolulu",
    },
  },
  {
    name: "a company that closes on the day a week without paying ends",
    script: {
      since: "2027-06-02",
      steps: [
        {
          by: "Ada",
          isLate: false,
          left: [],
          list: "L1",
          moved: [],
          people: [{ email: false, first: null, name: "Fay Qaa" }],
          what: "bring a list",
        },
        { isHeard: true, what: "add a card" },
        { what: "the card fails from its next month" },
        { days: 37, jobs: "on time", minute: 245, what: "wait" },
        { by: "Ada", what: "close" },
      ],
      timeZone: "America/Sao_Paulo",
    },
  },
  {
    name: "a list undone once a month ended and before we heard of the next",
    script: {
      since: "2027-03-07",
      steps: [
        { days: 0, jobs: "on time", minute: 840, what: "wait" },
        { isHeard: true, what: "add a card" },
        { days: 16, jobs: "on time", minute: 5, what: "wait" },
        bringOne("Fay Qaa"),
        { days: 16, jobs: "on time", minute: 5, what: "wait" },
        { by: "Ada", list: "L1", what: "undo a list" },
      ],
      timeZone: "Pacific/Honolulu",
    },
  },
  {
    name: "a card that Stripe ends seconds before its unpaid week does",
    script: {
      since: "2027-03-11",
      steps: [
        { days: 1, jobs: "on time", minute: 5, what: "wait" },
        { isHeard: true, what: "add a card" },
        { what: "the card fails from its next month" },
        { days: 38, jobs: "on time", minute: 5, what: "wait" },
        { what: "Stripe stops trying" },
        { days: 0, jobs: "on time", minute: 245, what: "wait" },
      ],
      timeZone: "America/Sao_Paulo",
    },
  },
  {
    name: "AI used on the day a second card is bought, before a contract starts",
    script: {
      since: "2027-04-15",
      steps: [
        { isHeard: true, what: "add a card" },
        { by: "Ada", what: "close" },
        { by: "Ada", what: "open again" },
        { isHeard: true, what: "add a card" },
        {
          aiInside: 100,
          every: 3,
          from: 1,
          long: 16,
          name: "c5",
          price: 400,
          unit: "personMonth",
          what: "agree on a contract",
        },
        { cents: 82, name: "m1", what: "use AI" },
      ],
      timeZone: "Pacific/Kiritimati",
    },
  },
  {
    name: "somebody who waits for a place, taken out and brought back that day",
    script: {
      since: "2027-06-10",
      steps: [
        { isHeard: true, what: "add a card" },
        bringOne("Bo Qaa"),
        { days: 1, jobs: "on time", minute: 600, what: "wait" },
        { by: "Ada", day: null, what: "take out", who: "Bo Qaa" },
        { isHeard: true, what: "pause the card in Stripe" },
        { by: "Ada", what: "bring back", who: "Bo Qaa" },
        { by: "Ada", day: 5, what: "say their last day", who: "Bo Qaa" },
        { by: "Ada", role: "writes", what: "change a role", who: "Bo Qaa" },
        { days: 1, jobs: "on time", minute: 600, what: "wait" },
        { by: "Ada", day: null, what: "take out", who: "Bo Qaa" },
        { by: "Ada", what: "bring back", who: "Bo Qaa" },
      ],
      timeZone: "Pacific/Kiritimati",
    },
  },
  {
    name: "a lesson that's there just after its contract ended",
    script: {
      since: "2027-03-10",
      steps: [
        agreeFor(3),
        { isNext: false, lastDay: 0, what: "end a contract" },
        ...LESSON_PAST_MIDNIGHT,
      ],
      timeZone: "America/Phoenix",
    },
  },
  {
    name: "a lesson that's there just after its month ended",
    script: {
      since: "2027-03-10",
      steps: [
        agreeFor(100),
        { days: 30, jobs: "on time", minute: 1000, what: "wait" },
        ...LESSON_PAST_MIDNIGHT,
      ],
      timeZone: "America/Phoenix",
    },
  },
  {
    name: "a list undone while our team has its card paused",
    script: {
      since: "2027-10-10",
      steps: [
        { isHeard: true, what: "add a card" },
        bringOne("Di Qaa"),
        { days: 3, jobs: "on time", minute: 600, what: "wait" },
        { isHeard: true, what: "pause the card in Stripe" },
        { by: "Ada", list: "L1", what: "undo a list" },
      ],
      timeZone: "America/Phoenix",
    },
  },
  {
    name: "somebody who's in, once a later entry of theirs only waits for a plan",
    script: {
      since: "2027-11-26",
      steps: [
        { by: "Ada", name: "Ed Qaa", typed: "Fay Qba", what: "join by a link" },
        { isHeard: true, what: "add a card" },
        bringOne("Ed Qaa"),
        { what: "cancel the card" },
        { days: 31, jobs: "on time", minute: 840, what: "wait" },
        { days: 1, jobs: "on time", minute: 600, what: "wait" },
        { by: "Ada", isYes: true, names: ["Fay Qba"], what: "answer who asked" },
        { name: "Ed Qaa", what: "accept an invitation" },
      ],
      timeZone: "America/Phoenix",
    },
  },
  {
    name: "a list undone the day after its plan ended, before another card that day",
    script: {
      since: "2027-09-26",
      steps: [
        {
          by: "Ada",
          isLate: false,
          left: [],
          list: "L1",
          moved: [],
          people: [{ email: false, first: 0, name: "Cy Qaa" }],
          what: "bring a list",
        },
        {
          aiInside: 100,
          every: 3,
          from: 0,
          long: 16,
          name: "c2",
          price: 400,
          unit: "personMonth",
          what: "agree on a contract",
        },
        { isNext: false, lastDay: 0, what: "end a contract" },
        { days: 1, jobs: "late", minute: 5, what: "wait" },
        { by: "Ada", list: "L1", what: "undo a list" },
        { isHeard: true, what: "add a card" },
      ],
      timeZone: "America/Sao_Paulo",
    },
  },
];
