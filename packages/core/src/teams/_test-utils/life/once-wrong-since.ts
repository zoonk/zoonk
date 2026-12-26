import { type Script } from "./live";
import { CALLS, COST, type Step, agreeFor } from "./once-wrong";

const IT_IS_THERE: Step[] = [
  { isMade: true, isTwice: false, late: null, names: ["m1"], what: "it's there or it fails" },
];

const failPlan = (name: string): Step[] => [
  { about: "one", cents: [COST.draft], kind: "outline", name, what: "something is being made" },
  { isMade: false, isTwice: false, late: null, names: [name], what: "it's there or it fails" },
];

type Brought = Extract<Step, { what: "bring a list" }>["people"][number];

const bringTwo = (...people: [Brought, Brought]): Step => ({
  by: "Ada",
  isLate: false,
  left: [],
  list: "L1",
  moved: [],
  people,
  what: "bring a list",
});

/** What it found once it had other currencies, clocks that change, calls that come late and two entries joined by hand. */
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
  {
    name: "two entries that become one on the day the company closed",
    script: {
      since: "2027-10-28",
      steps: [
        {
          by: "Ada",
          isLate: false,
          left: [],
          list: "L1",
          moved: [],
          people: [
            { email: true, first: null, name: "Gil Qaa" },
            { email: false, first: 6, name: "Cy Qba" },
            { email: true, first: 3, name: "Cy Qca" },
          ],
          what: "bring a list",
        },
        { days: 1, jobs: "on time", minute: 5, what: "wait" },
        { name: "Gil Qaa", what: "accept an invitation" },
        { isHeard: true, what: "add a card" },
        { days: 2, jobs: "on time", minute: 245, what: "wait" },
        { by: "Ada", what: "close" },
        { by: "Ada", listed: "Cy Qca", what: "say two are one", who: "Gil Qaa" },
      ],
      timeZone: "Europe/Berlin",
    },
  },
  {
    name: "somebody who made a link before their account was gone, joined with who they are now",
    script: {
      since: "2027-10-23",
      steps: [
        bringTwo(
          { email: true, first: null, name: "Hal Qaa" },
          { email: true, first: 3, name: "Cy Qba" },
        ),
        { by: "Ada", name: "Cy Qba", typed: "Gil Qea", what: "join by a link" },
        { how: "works", name: "Ada", what: "delete an account" },
        { name: "Hal Qaa", typed: "Di Qha", what: "join by their email" },
        { by: "Hal Qaa", what: "bring back", who: "Ada" },
        { by: "Hal Qaa", listed: "Ada", what: "say two are one", who: "Cy Qba" },
      ],
      timeZone: "Pacific/Honolulu",
    },
  },
  {
    name: "somebody who's in, joined with an entry whose first day is ahead",
    script: {
      since: "2027-02-02",
      steps: [
        bringTwo(
          { email: true, first: 20, name: "Fay Qaa" },
          { email: false, first: 3, name: "Gil Qba" },
        ),
        { days: 16, jobs: "on time", minute: 1425, what: "wait" },
        { name: "Fay Qaa", what: "accept an invitation" },
        { isHeard: true, what: "add a card" },
        { by: "Ada", listed: "Gil Qba", what: "say two are one", who: "Fay Qaa" },
      ],
      timeZone: "America/New_York",
    },
  },
  {
    name: "two entries that become one on the day the company closed, once it has another card",
    script: {
      since: "2027-10-03",
      steps: [
        bringTwo(
          { email: true, first: 1, name: "Ida Qaa" },
          { email: true, first: 20, name: "Fay Qba" },
        ),
        { days: 16, jobs: "on time", minute: 840, what: "wait" },
        { isHeard: true, what: "add a card" },
        { days: 16, jobs: "on time", minute: 5, what: "wait" },
        { by: "Ada", what: "close" },
        { by: "Ada", what: "open again" },
        { isHeard: true, what: "add a card" },
        { by: "Ada", listed: "Fay Qba", what: "say two are one", who: "Ada" },
      ],
      timeZone: "Pacific/Honolulu",
    },
  },
  {
    name: "whoever will own it, joined with an entry that had a last day",
    script: {
      since: "2027-12-16",
      steps: [
        { by: "Ada", name: "Bo Qca", typed: "Ed Qea", what: "join by a link" },
        {
          by: "Ada",
          isLate: false,
          left: [],
          list: "L1",
          moved: [],
          people: [{ email: true, first: 1, name: "Bo Qca" }],
          what: "bring a list",
        },
        { by: "Ada", day: 5, what: "say their last day", who: "Bo Qca" },
        { by: "Ada", role: "owns", what: "change a role", who: "Ed Qea" },
        { name: "Bo Qca", what: "accept an invitation" },
      ],
      timeZone: "Pacific/Honolulu",
    },
  },
];
