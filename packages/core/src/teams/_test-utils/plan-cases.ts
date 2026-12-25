import { PAY_EVERY_MONTHS } from "../../contracts/contract-terms";
import { type PayEvery } from "./sent-contract";

/** Each way our team can agree on a price, and one to try it for nothing. */
export type Way =
  | "trial"
  | {
      every: PayEvery;
      /** The price has some AI inside. */
      hasAi: boolean;
      kind: "price";
      unit: "everyone" | "personMonth";
    };

const PAY_EVERY = [...PAY_EVERY_MONTHS, null] as const;
const UNITS = ["everyone", "personMonth"] as const;

export const WAYS: Way[] = [
  "trial",
  ...UNITS.flatMap((unit) =>
    PAY_EVERY.map((every, index) => ({
      every,
      // Two of the four with it and two without, for either price.
      hasAi: index % 2 === (unit === "everyone" ? 0 : 1),
      kind: "price" as const,
      unit,
    })),
  ),
];

const DAYS_TO_START = ["yesterday", "today", "tomorrow", "in 40 days"] as const;
const LAST_DAYS = ["today", "tomorrow", "the last it can", "a day too late"] as const;
const WHENS = ["on its first day", "in the middle", "on its last day"] as const;
/** A healthy card, whose news may come late. One that fails has it as its first day, and a canceled one as its last. */
const RENEWAL = "on the day its month turns" as const;
const JOBS = ["on time", "a day late", "just before midnight", "just after midnight"] as const;

const STRIPES = [
  "answers",
  "tells us after midnight, twice",
  "fails once",
  "fails all along",
] as const;

type Change =
  | "buy a card"
  | "cancel the card"
  | "close"
  | "close and open again"
  | "close, open again and pay on an old page"
  | "close, pay on an old page and open again"
  | "keep the card"
  | "nothing"
  | "take back the next"
  | { agreeFrom: (typeof DAYS_TO_START)[number] }
  | { endOn: (typeof LAST_DAYS)[number] };

export type PlanCase = {
  change: Change;
  job: (typeof JOBS)[number];
  next: Way | null;
  now: Way | "canceled card" | "card" | "card that fails" | "none";
  stripe: (typeof STRIPES)[number];
  when: (typeof WHENS)[number] | typeof RENEWAL;
};

type CardNow = "canceled card" | "card" | "card that fails";

const CARDS: CardNow[] = ["card", "card that fails", "canceled card"];

export const isCard = (now: PlanCase["now"]): now is CardNow => CARDS.some((one) => one === now);

function listChanges({ next, now }: Pick<PlanCase, "next" | "now">): Change[] {
  const isContract = now !== "none" && !isCard(now);

  return [
    "nothing",
    ...DAYS_TO_START.map((agreeFrom) => ({ agreeFrom })),
    ...(next ? ["take back the next" as const] : []),
    "buy a card",
    ...(isCard(now)
      ? ([now === "canceled card" ? "keep the card" : "cancel the card"] as const)
      : []),
    // Refused while a contract runs or waits.
    "close",
    ...(isContract || next
      ? []
      : ([
          "close and open again",
          "close, pay on an old page and open again",
          "close, open again and pay on an old page",
        ] as const)),
    ...(isContract ? LAST_DAYS.map((endOn) => ({ endOn })) : []),
  ];
}

/** Everything that can meet: where Stripe has nothing to answer about a company, it only answers. */
export function listPlanCases(): PlanCase[] {
  const nows: PlanCase["now"][] = ["none", ...CARDS, ...WAYS];

  return nows.flatMap((now) =>
    [null, ...WAYS].flatMap((next) =>
      listChanges({ next, now }).flatMap((change) => {
        const whens =
          now === "none" ? [WHENS[0]] : [...WHENS, ...(now === "card" ? [RENEWAL] : [])];

        const isAsked =
          isCard(now) ||
          change === "buy a card" ||
          (typeof change === "string" && change.includes("old page"));

        const stripes = isAsked ? STRIPES : [STRIPES[0]];

        return whens.flatMap((when) =>
          stripes.flatMap((stripe) =>
            JOBS.map((job) => ({ change, job, next, now, stripe, when })),
          ),
        );
      }),
    ),
  );
}

function nameWay(way: PlanCase["now"] | null): string {
  if (way === null || typeof way === "string") {
    return way ?? "nothing";
  }

  return `a price for ${way.unit === "everyone" ? "everyone" : "each person"} every ${way.every ?? "time"}${way.hasAi ? ", with AI" : ""}`;
}

function nameChange(change: Change): string {
  if (typeof change === "string") {
    return change;
  }

  return "endOn" in change ? `end ${change.endOn}` : `agree for ${change.agreeFrom}`;
}

const nameColumns = ({ change, job, next, now, stripe, when }: PlanCase) => [
  nameWay(now),
  `then ${nameWay(next)}`,
  nameChange(change),
  when,
  `Stripe ${stripe}`,
  `job ${job}`,
];

export const namePlanCase = (one: PlanCase) => nameColumns(one).join(", ");

/** A prime, so it falls on another value of each column every time. */
const STEP = 701;

/** What reviews found, whose way of going wrong is gone: they're always walked. */
const FOUND: PlanCase[] = [
  {
    change: "close, open again and pay on an old page",
    job: "on time",
    next: null,
    now: "none",
    stripe: "answers",
    when: "on its first day",
  },
  {
    change: "close, pay on an old page and open again",
    job: "on time",
    next: null,
    now: "none",
    stripe: "answers",
    when: "on its first day",
  },
  {
    change: "close",
    job: "on time",
    next: null,
    now: "card that fails",
    stripe: "fails all along",
    when: "on its last day",
  },
  {
    change: "close, pay on an old page and open again",
    job: "just after midnight",
    next: null,
    now: "card",
    stripe: "answers",
    when: RENEWAL,
  },
  {
    change: "close, pay on an old page and open again",
    job: "on time",
    next: null,
    now: "canceled card",
    stripe: "answers",
    when: "on its last day",
  },
  {
    change: "buy a card",
    job: "just before midnight",
    next: null,
    now: "canceled card",
    stripe: "tells us after midnight, twice",
    when: "on its last day",
  },
  {
    change: "close and open again",
    job: "a day late",
    next: null,
    now: "card",
    stripe: "answers",
    when: "in the middle",
  },
  {
    change: { agreeFrom: "tomorrow" },
    job: "just after midnight",
    next: null,
    now: "card",
    stripe: "tells us after midnight, twice",
    when: RENEWAL,
  },
  {
    change: { agreeFrom: "today" },
    job: "just after midnight",
    next: null,
    now: "canceled card",
    stripe: "answers",
    when: "on its last day",
  },
  {
    change: { agreeFrom: "today" },
    job: "on time",
    next: null,
    now: "canceled card",
    stripe: "answers",
    when: "on its last day",
  },
  {
    change: "buy a card",
    job: "on time",
    next: null,
    now: "card",
    stripe: "tells us after midnight, twice",
    when: "on its first day",
  },
  {
    change: { agreeFrom: "yesterday" },
    job: "on time",
    next: null,
    now: { every: 1, hasAi: false, kind: "price", unit: "personMonth" },
    stripe: "answers",
    when: "in the middle",
  },
  {
    change: { agreeFrom: "tomorrow" },
    job: "just before midnight",
    next: null,
    now: "card",
    stripe: "fails all along",
    when: "in the middle",
  },
  {
    change: { agreeFrom: "today" },
    job: "on time",
    next: null,
    now: "card",
    stripe: "answers",
    when: "in the middle",
  },
];

/** An even part of them, and the first one with each value of a column that isn't in it. */
export function listSomePlanCases(): PlanCase[] {
  const cases = listPlanCases();
  const some = [...FOUND, ...cases.filter((_, index) => index % STEP === 0)];
  const seen = new Set(some.flatMap((one) => nameColumns(one)));

  for (const one of cases) {
    const names = nameColumns(one);

    if (names.some((name) => !seen.has(name))) {
      some.push(one);
      names.forEach((name) => seen.add(name));
    }
  }

  return some;
}
