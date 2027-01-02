import { type School, type SchoolKind, type Subscription } from "@zoonk/db";
import { getIsoDay } from "@zoonk/utils/calendar-day";
import { type Contract, type ContractStage, pickContract } from "../../contracts/contract";
import { type ContractNeed, listContractNeeds } from "../../contracts/contract-needs";
import { type PlanNow } from "../plans/find-plans";
import { readMonthlyUse } from "./monthly-use";

export type CustomerNeed = ContractNeed | { kind: "confirm" | "letIn" | "wantsIn"; since: Date };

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
  /** A teacher alone whose colleague said yes, waiting for our team. */
  admissions: { colleagueSaidYesAt: Date | null }[];
  agreements: { createdAt: Date }[];
  isConfirmed: boolean;
  /** When somebody asked our team to get into it, or into one of its schools. */
  joinsAsked: Date[];
  schools: (Pick<School, "confirmedAt" | "id" | "monthlyUse"> & {
    agreements: { createdAt: Date }[];
  })[];
  town: string | null;
};

type Card = Pick<Subscription, "id" | "periodEnd">;

/** In the order our team works them. */
const NEED_ORDER: CustomerNeed["kind"][] = [
  "asked",
  "wantsIn",
  "confirm",
  "letIn",
  "late",
  "ended",
  "trialEndsSoon",
  "endsSoon",
  "over",
];

/** Only those a plan covers, or all of them when it names none. */
export function sumStudents(
  schools: readonly Pick<School, "id" | "monthlyUse">[],
  coveredIds: readonly string[] = [],
): number | null {
  const covered = schools.filter(({ id }) => coveredIds.length === 0 || coveredIds.includes(id));

  const counted = covered.flatMap(({ monthlyUse }) => readMonthlyUse(monthlyUse)[0] ?? []);
  return counted.length > 0 ? counted.reduce((sum, { students }) => sum + students, 0) : null;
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

function findLetIn({ admissions }: StoredCustomer): CustomerNeed[] {
  return admissions.flatMap(({ colleagueSaidYesAt: since }) =>
    since ? [{ kind: "letIn", since }] : [],
  );
}

/** A card, or its network's plan. */
function hasOtherPlan(contracts: readonly Contract[], { current }: PlanNow): boolean {
  return current !== null && !contracts.some(({ subscriptionId }) => subscriptionId === current.id);
}

/** The one a customer's page is about. Null while something else runs, and theirs are only history. */
export function findCurrentContract(
  contracts: readonly Contract[],
  plan: PlanNow,
): Contract | null {
  return hasOtherPlan(contracts, plan) ? null : pickContract(contracts);
}

/** How a contract ends is nobody's to call about while a card or its network's plan goes on. */
function findContractNeeds({
  contracts,
  plan,
  students,
  today,
}: {
  contracts: readonly Contract[];
  plan: PlanNow;
  /** Where the plan it has covers. */
  students: number | null;
  today: string;
}): ContractNeed[] {
  const isOther = hasOtherPlan(contracts, plan);
  const people = plan.current && !isOther ? students : null;
  const needs = listContractNeeds({ contracts, people, today });
  return isOther ? needs.filter(({ kind }) => kind === "asked" || kind === "late") : needs;
}

function getStage({ current, last, next }: PlanNow, isAsking: boolean): SchoolCustomer["stage"] {
  if (current) {
    return current.isTrial ? "trial" : "active";
  }

  if (next) {
    return "upcoming";
  }

  if (isAsking) {
    return "asked";
  }

  return last ? "ended" : "none";
}

/** What it has, by the same answer that opens it, and only then how it's paid. */
function toPlan({
  cards,
  contracts,
  plan,
}: {
  cards: readonly Card[];
  contracts: readonly Contract[];
  plan: PlanNow;
}): Pick<SchoolCustomer, "endsOn" | "payHow" | "plan" | "stage"> {
  const isAsking = contracts.some(({ state }) => state === "asked");
  const shown = plan.current ?? plan.next ?? (isAsking ? null : plan.last);
  const contract = contracts.find(({ subscriptionId }) => shown && subscriptionId === shown.id);
  const card = cards.find(({ id }) => id === shown?.id);

  return {
    endsOn: contract?.stopsOn ?? card?.periodEnd ?? shown?.endsAt ?? null,
    payHow: contract?.payHow ?? (card ? "card" : null),
    plan: shown?.plan ?? null,
    stage: getStage(plan, isAsking),
  };
}

export function toCustomer({
  cards,
  contracts,
  now,
  plan,
  school,
}: {
  cards: readonly Card[];
  contracts: readonly Contract[];
  now: Date;
  plan: PlanNow;
  school: StoredCustomer;
}): SchoolCustomer {
  const { color, crestUrl, id, kind, name, place, schools, timeZone, town } = school;
  const inside = kind === "network" ? schools : [school];

  const needs = [
    ...findJoins(school),
    ...findWaiting(school),
    ...findLetIn(school),
    ...findContractNeeds({
      contracts,
      plan,
      students: sumStudents(inside, plan.current?.coveredIds),
      today: getIsoDay({ now, timeZone }),
    }),
  ];

  return {
    ...toPlan({ cards, contracts, plan }),
    color,
    crestUrl,
    id,
    kind,
    name,
    needs: needs.toSorted((a, b) => NEED_ORDER.indexOf(a.kind) - NEED_ORDER.indexOf(b.kind)),
    place,
    schoolCount: schools.length,
    students: sumStudents(inside),
    town,
  };
}

/** Somebody who asked to talk before they had a school here. */
export function toRequest({
  askedFor,
  contactName,
  createdAt,
  id,
}: Pick<Contract, "askedFor" | "contactName" | "createdAt" | "id">): SchoolCustomer {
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
  "takenBack",
  "ended",
  "declined",
];

/** What needs our team first, then what runs, then what's over. Each by name. */
export function compareCustomers(a: SchoolCustomer, b: SchoolCustomer): number {
  const rank = ({ needs: [first], stage }: SchoolCustomer) =>
    first ? NEED_ORDER.indexOf(first.kind) : NEED_ORDER.length + STAGE_ORDER.indexOf(stage);

  return rank(a) - rank(b) || a.name.localeCompare(b.name);
}
