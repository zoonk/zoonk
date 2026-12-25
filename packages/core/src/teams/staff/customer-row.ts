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
import { findRunAhead, isRunningAt, listContractDays } from "../../contracts/contract-runs";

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

/** The one it's on, as access has it, or else the next to start. */
export function pickTeamsContract<Contract extends StoredTeamsContract>(
  contracts: readonly Contract[],
  today: string,
): Contract | null {
  const run = findRunAhead(listContractDays(contracts), new Date(today));
  return run?.contract ?? pickContract(contracts, today);
}

/** One our team didn't end still runs after its last day, until another takes its place. */
export function listTeamsStages(
  contracts: readonly StoredTeamsContract[],
  today: string,
): Map<string, ContractStage> {
  const runs = new Map(listContractDays(contracts).map((run) => [run.contract.id, run]));
  const day = new Date(today);

  return new Map(
    contracts.map((contract) => {
      const run = runs.get(contract.id);

      if (run && isRunningAt(run, day)) {
        return [contract.id, contract.price === null ? "trial" : "active"];
      }

      if (contract.state === "agreed" && !run) {
        return [contract.id, "neverStarted"];
      }

      return [contract.id, getContractStage(contract, today)];
    }),
  );
}

function getCardStage({ endedAt, status }: TeamsCard): ContractStage {
  return endedAt || status === "canceled" ? "ended" : "active";
}

function toPlan({
  card,
  contracts,
  today,
}: {
  card: TeamsCard | undefined;
  contracts: readonly StoredTeamsContract[];
  today: string;
}): Pick<TeamsCustomer, "endsOn" | "payHow" | "stage"> {
  const contract = pickTeamsContract(contracts, today);

  if (contract) {
    return {
      endsOn: contract.endsOn,
      payHow: contract.payHow,
      stage: listTeamsStages(contracts, today).get(contract.id) ?? "none",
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
  const plan = toPlan({ card, contracts, today });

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
