import { type Subscription } from "@zoonk/db";
import { getIsoDay } from "@zoonk/utils/calendar-day";
import { MS_PER_DAY } from "@zoonk/utils/date";
import { type Contract, type ContractStage, pickContract } from "../../contracts/contract";
import { type ContractNeed, listContractNeeds } from "../../contracts/contract-needs";

/** `alone`: they made a course and nobody else is in, so it's worth a call. */
export type TeamsNeed =
  | ContractNeed
  | { kind: "aiNearCeiling" }
  | { kind: "aiPaused" }
  | { kind: "alone" }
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

export type TeamsCard = Pick<
  Subscription,
  "cancelAt" | "cancelAtPeriodEnd" | "endedAt" | "periodEnd" | "periodStart" | "status"
>;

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
};

const NEED_ORDER: TeamsNeed["kind"][] = [
  "asked",
  "late",
  "aiPaused",
  "cardFailed",
  "aiNearCeiling",
  "ended",
  "trialEndsSoon",
  "endsSoon",
  "over",
  "alone",
];

function getCardStage({ endedAt, status }: TeamsCard): ContractStage {
  return endedAt || status === "canceled" ? "ended" : "active";
}

function toPlan({
  card,
  contracts,
}: {
  card: TeamsCard | undefined;
  contracts: readonly Contract[];
}): Pick<TeamsCustomer, "endsOn" | "payHow" | "stage"> {
  const contract = pickContract(contracts);

  if (contract) {
    const { endsOn, payHow, stage, stopsOn } = contract;
    return { endsOn: stopsOn ?? endsOn, payHow, stage };
  }

  if (!card) {
    return { endsOn: null, payHow: null, stage: "none" };
  }

  return {
    endsOn: card.cancelAt ?? (card.cancelAtPeriodEnd ? card.periodEnd : card.endedAt),
    payHow: "card",
    stage: getCardStage(card),
  };
}

function daysSince(day: Date | null, now: Date): number {
  return day ? Math.floor((now.getTime() - day.getTime()) / MS_PER_DAY) : 0;
}

const CEILING_NEEDS = {
  near: { kind: "aiNearCeiling" },
  reached: { kind: "aiPaused" },
} as const satisfies Record<string, TeamsNeed>;

export function toTeamsCustomer({
  card,
  company,
  contracts,
  now,
}: {
  card: TeamsCard | undefined;
  company: StoredTeamsCompany;
  contracts: readonly Contract[];
  now: Date;
}): TeamsCustomer {
  const { ceiling, people, timeZone, trainings, ...shown } = company;
  const today = getIsoDay({ now, timeZone });
  const plan = toPlan({ card, contracts });

  const needs: TeamsNeed[] = [
    ...listContractNeeds({ contracts, people, today }),
    ...(ceiling ? [CEILING_NEEDS[ceiling]] : []),
    ...(card?.status === "past_due"
      ? [{ days: daysSince(card.periodStart, now), kind: "cardFailed" as const }]
      : []),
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

  return rank(a) - rank(b) || a.name.localeCompare(b.name);
}
