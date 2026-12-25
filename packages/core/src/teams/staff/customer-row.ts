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

export type StoredTeamsContract = OrganizationContract & {
  payments: Pick<ContractPayment, "amount" | "dueOn" | "paidOn">[];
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

/**
 * The one it's on, as access has it: the last that began, unless our team ended it. Nothing closes on its last
 * day, so it still runs while the next one is only agreed.
 */
export function pickTeamsContract<Contract extends StoredTeamsContract>(
  contracts: readonly Contract[],
  today: string,
): Contract | null {
  const day = new Date(today);

  const last = contracts
    .filter(
      ({ endsOn, startsOn, state }) =>
        state === "agreed" && startsOn && endsOn && startsOn <= day && endsOn >= startsOn,
    )
    .toSorted((a, b) => Number(b.startsOn) - Number(a.startsOn))[0];

  return last && getTeamsStage(last, today) !== "ended" ? last : pickContract(contracts, today);
}

/** One our team didn't end still runs after its last day. */
export function getTeamsStage(contract: StoredTeamsContract, today: string): ContractStage {
  const stage = getContractStage(contract, today);

  // Another one that takes its place writes no reason.
  if (stage !== "ended" || contract.endedWhy) {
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
  const plan = toPlan({ card, contract: pickTeamsContract(contracts, today), today });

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

export function compareTeamsCustomers(a: TeamsCustomer, b: TeamsCustomer): number {
  const rank = ({ needs: [first], stage }: TeamsCustomer) =>
    first ? NEED_ORDER.indexOf(first.kind) : NEED_ORDER.length + STAGE_ORDER.indexOf(stage);

  return rank(a) - rank(b) || a.name.localeCompare(b.name);
}
