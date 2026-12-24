import { type ContractPayment, type OrganizationContract, type Subscription } from "@zoonk/db";
import { getIsoDay } from "@zoonk/utils/calendar-day";
import { MS_PER_DAY } from "@zoonk/utils/date";
import {
  type ContractNeed,
  type ContractStage,
  getContractStage,
  listContractNeeds,
  pickContract,
} from "../../contracts/contract-needs";

/** `alone`: they made a course and nobody else is in, so it's worth a call. */
export type TeamsNeed =
  | ContractNeed
  | { kind: "aiNearCeiling" }
  /** Its AI stopped until its first bill is paid, or until our team says so. */
  | { kind: "aiPaused" }
  | { kind: "alone" }
  | { days: number; kind: "cardFailed" };

export type TeamsCustomer = {
  color: string | null;
  /** Null for a request from somebody we have no company for. */
  country: string | null;
  endsOn: Date | null;
  id: string;
  learned: number;
  logo: string | null;
  name: string;
  needs: TeamsNeed[];
  /** `card`, or how the contract is paid. */
  payHow: string | null;
  people: number;
  stage: ContractStage | "none";
};

/** With what it pays this month, which only the rows on a page need. */
export type ListedTeamsCustomer = TeamsCustomer & {
  month: { cents: number; currency: string } | null;
};

export type StoredTeamsContract = OrganizationContract & {
  payments: Pick<ContractPayment, "dueOn" | "paidOn">[];
};

export type TeamsCard = Pick<
  Subscription,
  "cancelAt" | "cancelAtPeriodEnd" | "endedAt" | "periodEnd" | "periodStart" | "status"
>;

export type StoredTeamsCompany = {
  /** How close it is to our ceiling, for one that never paid a bill. */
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

/** Nothing closes on a contract's last day, so one our team didn't end still runs. */
export function getTeamsStage(contract: StoredTeamsContract, today: string): ContractStage {
  const stage = getContractStage(contract, today);

  if (stage !== "ended" || contract.endedAt) {
    return stage;
  }

  return contract.price === null ? "trial" : "active";
}

function getCardStage({ endedAt, status }: TeamsCard): ContractStage {
  return endedAt || status === "canceled" ? "ended" : "active";
}

function toPlan({
  card,
  contract,
  today,
}: {
  card: TeamsCard | undefined;
  contract: StoredTeamsContract | null;
  today: string;
}): Pick<TeamsCustomer, "endsOn" | "payHow" | "stage"> {
  if (contract) {
    return {
      endsOn: contract.endsOn,
      payHow: contract.payHow,
      stage: getTeamsStage(contract, today),
    };
  }

  if (!card) {
    return { endsOn: null, payHow: null, stage: "none" };
  }

  return {
    // One that renews has no end to show.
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
  contracts: readonly StoredTeamsContract[];
  now: Date;
}): TeamsCustomer {
  const { ceiling, people, timeZone, trainings, ...shown } = company;
  const today = getIsoDay({ now, timeZone });
  const plan = toPlan({ card, contract: pickContract(contracts, today), today });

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

/** Somebody who asked to talk before they had a company here. */
export function toTeamsRequest({
  askedFor,
  contactName,
  createdAt,
  id,
}: Pick<OrganizationContract, "askedFor" | "contactName" | "createdAt" | "id">): TeamsCustomer {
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
  "neverStarted",
  "ended",
  "declined",
];

/** What needs our team first, then what runs, then what's over. Each by name. */
export function compareTeamsCustomers(a: TeamsCustomer, b: TeamsCustomer): number {
  const rank = ({ needs: [first], stage }: TeamsCustomer) =>
    first ? NEED_ORDER.indexOf(first.kind) : NEED_ORDER.length + STAGE_ORDER.indexOf(stage);

  return rank(a) - rank(b) || a.name.localeCompare(b.name);
}
