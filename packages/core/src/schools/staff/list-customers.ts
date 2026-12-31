import "server-only";
import { type Filter, db } from "@zoonk/db";
import { normalizeString } from "@zoonk/utils/string";
import { io } from "next/cache";
import { cache } from "react";
import { CONTRACT_PLANS } from "../../contracts/contract-terms";
import { NO_PLANS, findPlans } from "../../contracts/find-plans";
import { getStaffSessionUser } from "../../staff/_utils/staff-session";
import { ADMISSION_TO_CHECK } from "../alone/open-admission";
import {
  type SchoolCustomer,
  type StoredCustomer,
  compareCustomers,
  toCustomer,
  toRequest,
} from "./customer-row";

export const CUSTOMER_VIEWS = ["todo", "all", "trial", "active", "ended"] as const;
export type CustomerView = (typeof CUSTOMER_VIEWS)[number];

const MOST_WITHOUT_PLAN = 50;

const WAITING = {
  checkedAt: { isNull: true },
  refusedAt: { isNull: true },
} satisfies Filter<"schoolAgreements">;

const agreements = { columns: { createdAt: true }, where: WAITING } as const;

const SCHOOL_FIELDS = {
  columns: { settings: false },
  with: {
    admissions: { columns: { colleagueSaidYesAt: true }, where: ADMISSION_TO_CHECK },
    agreements,
    officialSchool: { columns: { town: true } },
    schools: {
      columns: { confirmedAt: true, id: true, joinAskedAt: true, monthlyUse: true },
      with: { agreements },
    },
  },
} as const;

function findSchools(where: Filter<"schools">) {
  return db.query.schools.findMany({
    ...SCHOOL_FIELDS,
    limit: "name" in where ? MOST_WITHOUT_PLAN : undefined,
    orderBy: { id: "asc" },
    where,
  });
}

type FoundSchool = Awaited<ReturnType<typeof findSchools>>[number];

function toStored({ confirmedAt, officialSchool, ...school }: FoundSchool): StoredCustomer {
  return {
    ...school,
    isConfirmed: confirmedAt !== null,
    joinsAsked: [school, ...school.schools].flatMap(({ joinAskedAt }) => joinAskedAt ?? []),
    town: school.town ?? officialSchool?.town ?? null,
  };
}

/** Every school and network with a plan, a trial or a question, and by name the ones with none. */
const readCustomers = cache(async (search?: string): Promise<SchoolCustomer[]> => {
  await io();

  const [contracts, cards, waiting, joins, admissions] = await Promise.all([
    db.query.organizationContracts.findMany({
      where: { product: "schools", state: { ne: "declined" } },
      with: {
        payments: {
          columns: { amount: true, dueOn: true, paidOn: true },
          where: { paidOn: { isNull: true } },
        },
        subscription: { columns: { plan: true } },
      },
    }),
    db.query.subscriptions.findMany({
      columns: { id: true, periodEnd: true, referenceId: true },
      where: { plan: { in: [...CONTRACT_PLANS.schools] }, provider: "stripe" },
    }),
    db.query.schoolAgreements.findMany({
      columns: {},
      where: { ...WAITING, school: { confirmedAt: { isNull: true } } },
      with: { school: { columns: { id: true, parentId: true } } },
    }),
    db.query.schools.findMany({
      columns: { id: true, parentId: true },
      where: { joinAskedAt: { isNotNull: true } },
    }),
    db.query.schoolAdmissions.findMany({ columns: { schoolId: true }, where: ADMISSION_TO_CHECK }),
  ]);

  const signers = [
    ...contracts.flatMap(({ organizationId }) => organizationId ?? []),
    ...cards.map(({ referenceId }) => referenceId),
    ...[...waiting.map(({ school }) => school), ...joins].map(({ id, parentId }) => parentId ?? id),
    ...admissions.map(({ schoolId }) => schoolId),
  ];

  const [known, withoutPlan] = await Promise.all([
    findSchools({ id: { in: [...new Set(signers)] } }),
    search
      ? findSchools({
          id: { notIn: signers },
          name: { ilike: `%${search}%` },
          parentId: { isNull: true },
        })
      : [],
  ]);

  const now = new Date();
  const schools = [...known, ...withoutPlan];
  const holders = schools.map(({ id, parentId }) => ({ id, lenderId: parentId }));
  const plans = await findPlans({ holders, now, product: "schools" });

  const customers = schools.map((school) =>
    toCustomer({
      cards,
      contracts: contracts.filter(({ organizationId }) => organizationId === school.id),
      now,
      plan: plans.get(school.id) ?? NO_PLANS,
      school: toStored(school),
    }),
  );

  const requests = contracts.filter(({ organizationId }) => organizationId === null);
  return [...requests.map((contract) => toRequest(contract)), ...customers];
});

function isInView({ needs, stage }: SchoolCustomer, view: CustomerView): boolean {
  if (view === "all") {
    return true;
  }

  return view === "todo" ? needs.length > 0 : stage === view;
}

type Search = { limit: number; offset: number; search?: string; view: CustomerView };

/** For the readers that checked who asks. What needs our team comes first. */
export async function searchCustomers({ limit, offset, search, view }: Search) {
  const words = normalizeString(search ?? "").split(" ");
  const customers = await readCustomers(search);

  const found = customers
    .filter(({ name, town }) => {
      const text = normalizeString(`${name} ${town ?? ""}`);
      return words.every((word) => text.includes(word));
    })
    .filter((customer) => isInView(customer, view))
    .toSorted((a, b) => compareCustomers(a, b));

  return {
    customers: found.slice(offset, offset + limit),
    toDo: customers.filter(({ needs }) => needs.length > 0).length,
    total: found.length,
  };
}

/** One row for whoever signs. */
export async function listSchoolCustomers(search: Search) {
  const staff = await getStaffSessionUser();

  return staff.status === "ready"
    ? { ...(await searchCustomers(search)), status: "ready" as const }
    : staff;
}

/** Internal bridge for Admin's inbox, which checks staff itself. */
export async function countSchoolsToDo(): Promise<{ count: number; oldest: Date | null }> {
  const customers = await readCustomers();
  const waiting = customers.filter(({ needs }) => needs.length > 0);

  const [oldest] = waiting
    .flatMap(({ needs }) => needs.flatMap((need) => ("since" in need ? [need.since] : [])))
    .toSorted((a, b) => Number(a) - Number(b));

  return { count: waiting.length, oldest: oldest ?? null };
}
