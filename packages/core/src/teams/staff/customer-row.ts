import { isUnpaid } from "@zoonk/auth/stripe/stop-web-plus";
import { getIsoDay } from "@zoonk/utils/calendar-day";
import { MS_PER_DAY } from "@zoonk/utils/date";
import { type Card, findCard, hasDay } from "../../contracts/card";
import { type Contract, type ContractStage, findNext, isRunning } from "../../contracts/contract";
import { type ContractNeed, listContractNeeds } from "../../contracts/contract-needs";
import { type Plans } from "../../contracts/read-plans";

/** `alone`: they made a course and nobody else is in, so it's worth a call. */
export type TeamsNeed =
  | ContractNeed
  | { kind: "aiNearCeiling" }
  | { kind: "aiPaused" }
  | { kind: "alone" }
  | { kind: "closedOwnerless" }
  | { kind: "ownerless" }
  | { days: number; kind: "cardFailed" };

export type TeamsCustomer = {
  color: string | null;
  country: string | null;
  endsOn: Date | null;
  id: string;
  learned: number;
  logo: string | null;
  name: string;
  needs: TeamsNeed[];
  payHow: string | null;
  people: number;
  stage: ContractStage | "none";
};

export type ListedTeamsCustomer = TeamsCustomer & {
  month: { cents: number; currency: string } | null;
};

export type StoredTeamsCompany = {
  ceiling: "near" | "reached" | null;
  color: string | null;
  country: string;
  id: string;
  learned: number;
  logo: string | null;
  name: string;
  people: number;
  timeZone: string;
  trainings: number;
  isClosed: boolean;
  /** Nobody can stop what it pays. Our hourly job mends that, so one that stays open here needs us. */
  isOwnerless: boolean;
  /** Since when a bill of its card waits, the oldest. */
  unpaidSince: Date | null;
};

const NEED_ORDER: TeamsNeed["kind"][] = [
  "asked",
  "ownerless",
  "late",
  "aiPaused",
  "cardFailed",
  "aiNearCeiling",
  "ended",
  "trialEndsSoon",
  "endsSoon",
  "over",
  "closedOwnerless",
  "alone",
];

type Shown = Pick<TeamsCustomer, "endsOn" | "payHow" | "stage">;

function describeCard({ isOver, stopsOn }: Card): Shown {
  return { endsOn: stopsOn, payHow: "card", stage: isOver ? "ended" : "active" };
}

function describeContract({ endsOn, payHow, stage, stopsOn }: Contract): Shown {
  return { endsOn: stopsOn ?? endsOn, payHow, stage };
}

/** What gives them everything now, or a card that failed, and else the next one, and else the last they had. */
function toPlan({ cards, contracts }: Plans): Shown {
  const running = contracts.find((contract) => isRunning(contract));
  const card = findCard(cards);
  const next = findNext(contracts);

  if (running) {
    return describeContract(running);
  }

  if (card) {
    return describeCard(card);
  }

  if (next) {
    return describeContract(next);
  }

  const asked = contracts.find(({ stage }) => stage === "asked");

  if (asked) {
    return describeContract(asked);
  }

  const over = [
    ...cards.filter((one) => hasDay(one)).map((one) => describeCard(one)),
    ...contracts.filter(({ stage }) => stage === "ended").map((one) => describeContract(one)),
  ];

  const [last] = over.toSorted((a, b) => Number(b.endsOn) - Number(a.endsOn));
  return last ?? { endsOn: null, payHow: null, stage: "none" };
}

function daysSince(day: Date | null, now: Date): number {
  return day ? Math.floor((now.getTime() - day.getTime()) / MS_PER_DAY) : 0;
}

const CEILING_NEEDS = {
  near: { kind: "aiNearCeiling" },
  reached: { kind: "aiPaused" },
} as const satisfies Record<string, TeamsNeed>;

export function toTeamsCustomer({
  company,
  now,
  plans,
}: {
  company: StoredTeamsCompany;
  now: Date;
  plans: Plans;
}): TeamsCustomer {
  const { ceiling, isClosed, isOwnerless, people, timeZone, trainings, unpaidSince, ...shown } =
    company;

  const today = getIsoDay({ now, timeZone });
  const plan = toPlan(plans);
  const card = findCard(plans.cards);

  const failedSince = card && isUnpaid(card) ? card.periodStart : null;
  const ofContracts = listContractNeeds({ ...plans, people, today });

  // What the card of a plan that goes on just failed to pay is said once, as that.
  const billDays =
    unpaidSince && !(failedSince && unpaidSince >= failedSince)
      ? [daysSince(unpaidSince, now)]
      : [];

  const late = [
    ...ofContracts.flatMap((need) => (need.kind === "late" ? [need.days] : [])),
    ...billDays,
  ];

  const needs: TeamsNeed[] = [
    ...ofContracts.filter(({ kind }) => kind !== "late"),
    ...(late.length > 0 ? [{ days: Math.max(...late), kind: "late" as const }] : []),
    ...(ceiling ? [CEILING_NEEDS[ceiling]] : []),
    ...(isOwnerless
      ? [{ kind: isClosed ? ("closedOwnerless" as const) : ("ownerless" as const) }]
      : []),
    ...(failedSince ? [{ days: daysSince(failedSince, now), kind: "cardFailed" as const }] : []),
    ...(plan.stage === "none" && people <= 1 && trainings > 0 ? [{ kind: "alone" as const }] : []),
  ];

  return {
    ...shown,
    ...plan,
    needs: needs.toSorted((a, b) => NEED_ORDER.indexOf(a.kind) - NEED_ORDER.indexOf(b.kind)),
    people,
  };
}

export function toTeamsRequest({
  askedFor,
  contactName,
  createdAt,
  id,
}: Pick<Contract, "askedFor" | "contactName" | "createdAt" | "id">): TeamsCustomer {
  return {
    color: null,
    country: null,
    endsOn: null,
    id,
    learned: 0,
    logo: null,
    name: askedFor?.split("\n")[0] ?? contactName ?? "",
    needs: [{ kind: "asked", since: createdAt }],
    payHow: null,
    people: 0,
    stage: "asked",
  };
}

const STAGE_ORDER: TeamsCustomer["stage"][] = [
  "asked",
  "active",
  "trial",
  "upcoming",
  "none",
  "takenBack",
  "ended",
  "declined",
];

export function compareTeamsCustomers(a: TeamsCustomer, b: TeamsCustomer): number {
  const rank = ({ needs: [first], stage }: TeamsCustomer) =>
    first ? NEED_ORDER.indexOf(first.kind) : NEED_ORDER.length + STAGE_ORDER.indexOf(stage);

  return rank(a) - rank(b) || a.name.localeCompare(b.name) || a.id.localeCompare(b.id);
}
