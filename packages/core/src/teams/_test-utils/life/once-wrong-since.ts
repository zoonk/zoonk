import { type Script } from "./live";
import { CALLS, COST, type Step, agreeFor } from "./once-wrong";

const IT_IS_THERE: Step[] = [
  { isMade: true, isTwice: false, late: null, names: ["m1"], what: "it's there or it fails" },
];

const failPlan = (name: string): Step[] => [
  { about: "one", cents: [COST.draft], kind: "outline", name, what: "something is being made" },
  { isMade: false, isTwice: false, late: null, names: [name], what: "it's there or it fails" },
];

/** What it found once it had other currencies, clocks that change and calls that come late. */
export const WRONG_SINCE: { name: string; script: Script }[] = [
  {
    name: "a lesson that's there while our team has its card paused, in a month we just heard of",
    script: {
      since: "2027-10-10",
      steps: [
        { by: "Ada", day: null, what: "take out", who: "Ada" },
        { isHeard: true, what: "add a card" },
        { days: 31, jobs: "on time", minute: 1425, what: "wait" },
        { about: "one", cents: CALLS, kind: "lesson", name: "m1", what: "something is being made" },
        { isHeard: true, what: "pause the card in Stripe" },
        ...IT_IS_THERE,
      ],
      timeZone: "America/Phoenix",
    },
  },
  {
    name: "a picture that comes a month after its lesson, when a dollar is something else",
    script: {
      country: "DE",
      since: "2027-11-01",
      steps: [
        agreeFor(100),
        { days: 29, jobs: "on time", minute: 600, what: "wait" },
        {
          about: "one",
          cents: [...CALLS, COST.check],
          kind: "lesson",
          name: "m1",
          what: "something is being made",
        },
        ...IT_IS_THERE,
        { days: 1, jobs: "on time", minute: 600, what: "wait" },
        { cents: COST.check, name: "m1", what: "another call comes" },
      ],
      timeZone: "Europe/Berlin",
    },
  },
  {
    name: "a course's plan that failed three times, asked for again the next morning",
    script: {
      since: "2027-11-01",
      steps: [
        agreeFor(100),
        { days: 0, jobs: "on time", minute: 840, what: "wait" },
        ...["m1", "m2", "m3", "m4"].flatMap((name) => failPlan(name)),
        { days: 1, jobs: "on time", minute: 245, what: "wait" },
        ...failPlan("m5"),
      ],
      timeZone: "Pacific/Kiritimati",
    },
  },
];
