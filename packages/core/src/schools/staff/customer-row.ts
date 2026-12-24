import {
  type ContractPayment,
  type OrganizationContract,
  type School,
  type SchoolKind,
  type Subscription,
} from "@zoonk/db";
import { getIsoDay } from "@zoonk/utils/calendar-day";
import {
  type ContractNeed,
  type ContractStage,
  getContractStage,
  listContractNeeds,
  pickContract,
} from "../../contracts/contract-needs";
import { readMonthlyUse } from "./monthly-use";

export type CustomerNeed = ContractNeed | { kind: "confirm" | "wantsIn"; since: Date };

export type SchoolCustomer = {
  color: string | null;
  crestUrl: string | null;
  endsOn: Date | null;
  /** The school's or the network's. A request from somebody we have no school for has its own. */
  id: string;
  /** Null for a request from somebody we have no school for. */
  kind: SchoolKind | null;
  name: string;
  needs: CustomerNeed[];
  /** `card`, or how the contract is paid. */
  payHow: string | null;
  place: string | null;
  plan: string | null;
  /** How many a network has. */
  schoolCount: number;
  stage: ContractStage | "none";
  /** Null while nobody counted, so a new customer never reads as an empty school. */
  students: number | null;
  town: string | null;
};

export type StoredCustomer = Pick<
  School,
  "color" | "crestUrl" | "id" | "kind" | "monthlyUse" | "name" | "place" | "timeZone"
> & {
  agreements: { createdAt: Date }[];
  isConfirmed: boolean;
  /** When somebody asked our team to get into it, or into one of its schools. */
  joinsAsked: Date[];
  schools: (Pick<School, "confirmedAt" | "monthlyUse"> & { agreements: { createdAt: Date }[] })[];
  town: string | null;
};

type Contract = OrganizationContract & {
  payments: Pick<ContractPayment, "dueOn" | "paidOn">[];
  subscription: Pick<Subscription, "plan"> | null;
};

type Card = Pick<Subscription, "endedAt" | "periodEnd" | "plan" | "status">;

/** In the order our team works them. */
const NEED_ORDER: CustomerNeed["kind"][] = [
  "asked",
  "wantsIn",
  "confirm",
  "late",
  "ended",
  "trialEndsSoon",
  "endsSoon",
  "over",
];

export function sumStudents(schools: readonly Pick<School, "monthlyUse">[]): number | null {
  const counted = schools.flatMap(({ monthlyUse }) => readMonthlyUse(monthlyUse)[0] ?? []);
  return counted.length > 0 ? counted.reduce((sum, { students }) => sum + students, 0) : null;
}

function getCardStage({ endedAt, status }: Card): ContractStage {
  if (endedAt || status === "canceled") {
    return "ended";
  }

  return status === "trialing" ? "trial" : "active";
}

function findWaiting({ agreements, isConfirmed, schools }: StoredCustomer): CustomerNeed[] {
  const inside = schools
    .filter(({ confirmedAt }) => confirmedAt === null)
    .flatMap((school) => school.agreements);

  const [oldest] = isConfirmed
    ? []
    : [...agreements, ...inside].toSorted((a, b) => Number(a.createdAt) - Number(b.createdAt));

  return oldest ? [{ kind: "confirm", since: oldest.createdAt }] : [];
}

function findJoins({ joinsAsked }: StoredCustomer): CustomerNeed[] {
  const [oldest] = joinsAsked.toSorted((a, b) => Number(a) - Number(b));
  return oldest ? [{ kind: "wantsIn", since: oldest }] : [];
}

function toPlan({
  card,
  contract,
  today,
}: {
  card: Card | undefined;
  contract: Contract | null;
  today: string;
}): Pick<SchoolCustomer, "endsOn" | "payHow" | "plan" | "stage"> {
  if (contract) {
    return {
      endsOn: contract.endsOn,
      payHow: contract.payHow,
      plan: contract.subscription?.plan ?? null,
      stage: getContractStage(contract, today),
    };
  }

  return card
    ? { endsOn: card.periodEnd, payHow: "card", plan: card.plan, stage: getCardStage(card) }
    : { endsOn: null, payHow: null, plan: null, stage: "none" };
}

export function toCustomer({
  card,
  contracts,
  now,
  school,
}: {
  card: Card | undefined;
  contracts: readonly Contract[];
  now: Date;
  school: StoredCustomer;
}): SchoolCustomer {
  const { color, crestUrl, id, kind, name, place, schools, timeZone, town } = school;
  const today = getIsoDay({ now, timeZone });
  const students = sumStudents(kind === "network" ? schools : [school]);

  const needs = [
    ...findJoins(school),
    ...findWaiting(school),
    ...listContractNeeds({ contracts, people: students, today }),
  ];

  return {
    ...toPlan({ card, contract: pickContract(contracts, today), today }),
    color,
    crestUrl,
    id,
    kind,
    name,
    needs: needs.toSorted((a, b) => NEED_ORDER.indexOf(a.kind) - NEED_ORDER.indexOf(b.kind)),
    place,
    schoolCount: schools.length,
    students,
    town,
  };
}

/** Somebody who asked to talk before they had a school here. */
export function toRequest({
  askedFor,
  contactName,
  createdAt,
  id,
}: Pick<OrganizationContract, "askedFor" | "contactName" | "createdAt" | "id">): SchoolCustomer {
  return {
    color: null,
    crestUrl: null,
    endsOn: null,
    id,
    kind: null,
    name: askedFor?.split("\n")[0] ?? contactName ?? "",
    needs: [{ kind: "asked", since: createdAt }],
    payHow: null,
    place: null,
    plan: null,
    schoolCount: 0,
    stage: "asked",
    students: null,
    town: null,
  };
}

const STAGE_ORDER: SchoolCustomer["stage"][] = [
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
export function compareCustomers(a: SchoolCustomer, b: SchoolCustomer): number {
  const rank = ({ needs: [first], stage }: SchoolCustomer) =>
    first ? NEED_ORDER.indexOf(first.kind) : NEED_ORDER.length + STAGE_ORDER.indexOf(stage);

  return rank(a) - rank(b) || a.name.localeCompare(b.name);
}
