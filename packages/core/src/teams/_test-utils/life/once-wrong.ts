import { type Script } from "./live";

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
        {
          by: "Ada",
          isLate: false,
          left: [],
          list: "L1",
          moved: [],
          people: [{ email: true, first: null, name: "Fay Qaa" }],
          what: "bring a list",
        },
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
        { cents: 82, what: "use AI" },
      ],
      timeZone: "Pacific/Kiritimati",
    },
  },
];
