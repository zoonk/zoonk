import "server-only";
import { type BrandPeriod, db, desc } from "@zoonk/db";
import { normalizeString } from "@zoonk/utils/string";
import { io } from "next/cache";
import { cache } from "react";
import { listBillTerms } from "../../brands/billing/_utils/bill-terms";
import { listHeld } from "../../brands/billing/_utils/held";
import { getCeilingState } from "../../brands/billing/_utils/note-bill";
import { readRequests } from "../../contracts/read-contracts";
import { readPlans } from "../../contracts/read-plans";
import { getStaffSessionUser } from "../../staff/_utils/staff-session";
import { readTeamMonths } from "../money/_utils/read-team-month";
import { listOwnerless } from "../people/_utils/owners";
import {
  type ListedTeamsCustomer,
  type StoredTeamsCompany,
  type TeamsCustomer,
  compareTeamsCustomers,
  toTeamsCustomer,
  toTeamsRequest,
} from "./customer-row";
import { countTeams, readCompanies } from "./teams-customers-db";

export const TEAMS_VIEWS = ["todo", "all", "alone", "active", "ended"] as const;
export type TeamsView = (typeof TEAMS_VIEWS)[number];

type Company = Awaited<ReturnType<typeof readCompanies>>[number];

function listRunning(now: Date, organizationIds: string[]): Promise<BrandPeriod[]> {
  return db.query.brandPeriods.findMany({
    where: {
      closedAt: { isNull: true },
      endsAt: { gt: now },
      organization: { kind: "teams" },
      organizationId: { in: organizationIds },
      startsAt: { lte: now },
    },
  });
}

async function readCeilings(
  now: Date,
  companies: readonly Company[],
): Promise<Map<string, StoredTeamsCompany["ceiling"]>> {
  const unpaid = companies.filter(({ aiCeilingEndedAt }) => aiCeilingEndedAt === null);

  if (unpaid.length === 0) {
    return new Map();
  }

  const ids = unpaid.map(({ organizationId }) => organizationId);
  const running = await listRunning(now, ids);

  const runningIds = running.map(({ organizationId }) => organizationId);

  const [terms, held] = await Promise.all([
    listBillTerms(db, runningIds),
    listHeld(db, runningIds),
  ]);

  return new Map(
    running.map((period) => {
      const { organizationId } = period;
      const own = terms.get(organizationId);
      const theirs = held.filter((one) => one.organizationId === organizationId);

      return [
        organizationId,
        own ? getCeilingState({ held: theirs, period, terms: own }) : null,
      ] as const;
    }),
  );
}

async function withMonths(
  now: Date,
  customers: readonly TeamsCustomer[],
): Promise<ListedTeamsCustomer[]> {
  const { months } = await readTeamMonths(db, {
    now,
    onlyNow: true,
    organizationIds: customers.map(({ id }) => id),
  });

  // The oldest first, so of a card that ends today and one bought since, the new one's is kept.
  const byCompany = new Map(months.toReversed().map((month) => [month.organizationId, month]));

  return customers.map((customer) => {
    const month = byCompany.get(customer.id);

    return {
      ...customer,
      month: month ? { cents: month.totalCents, currency: month.currency } : null,
    };
  });
}

const readCustomers = cache(async (): Promise<TeamsCustomer[]> => {
  await io();
  const now = new Date();

  const companies = await readCompanies(db);

  const [organizations, requests, plans, counts, ceilings, unpaid, nobodys] = await Promise.all([
    db.query.organizations.findMany({
      columns: { id: true, logo: true, name: true },
      where: { kind: "teams" },
    }),
    readRequests({ now, product: "teams" }),
    readPlans({
      now,
      organizationIds: companies.map(({ organizationId }) => organizationId),
      product: "teams",
    }),
    countTeams(now),
    readCeilings(now, companies),
    db.query.brandUnpaidInvoices.findMany({
      columns: { since: true },
      orderBy: (row) => [desc(row.since), desc(row.id)],
      where: { period: { organization: { kind: "teams" } } },
      with: { period: { columns: { organizationId: true } } },
    }),
    listOwnerless(db),
  ]);

  const ownerless = new Set(nobodys.map(({ organizationId }) => organizationId));

  // The oldest of each is the last one written.
  const unpaidSince = new Map(unpaid.map(({ period, since }) => [period.organizationId, since]));

  const looks = new Map(organizations.map((organization) => [organization.id, organization]));

  const customers = companies.flatMap(
    ({ closedAt, color, country, organizationId: id, timeZone }) => {
      const look = looks.get(id);

      return look
        ? [
            toTeamsCustomer({
              company: {
                ceiling: ceilings.get(id) ?? null,
                color,
                country,
                id,
                isClosed: closedAt !== null,
                isOwnerless: ownerless.has(id),
                learned: counts.learned.get(id) ?? 0,
                logo: look.logo,
                name: look.name,
                people: counts.people.get(id) ?? 0,
                timeZone,
                trainings: counts.trainings.get(id) ?? 0,
                unpaidSince: unpaidSince.get(id) ?? null,
              },
              now,
              plans: {
                cards: plans.cards.filter(({ referenceId }) => referenceId === id),
                contracts: plans.contracts.filter(({ organizationId }) => organizationId === id),
              },
            }),
          ]
        : [];
    },
  );

  return [...requests.map((contract) => toTeamsRequest(contract)), ...customers];
});

function isInView({ needs, people, stage }: TeamsCustomer, view: TeamsView): boolean {
  switch (view) {
    case "active":
      return stage === "active" || stage === "trial";
    case "all":
      return true;
    case "alone":
      return stage === "none" && people <= 1;
    case "ended":
      return stage === "ended";
    case "todo":
      return needs.length > 0;
    default:
      return view satisfies never;
  }
}

export async function listTeamsCustomers({
  limit,
  offset,
  search,
  view,
}: {
  limit: number;
  offset: number;
  search?: string;
  view: TeamsView;
}) {
  const staff = await getStaffSessionUser();

  if (staff.status !== "ready") {
    return staff;
  }

  const words = normalizeString(search ?? "").split(" ");
  const customers = await readCustomers();

  const found = customers
    .filter(({ name }) => words.every((word) => normalizeString(name).includes(word)))
    .filter((customer) => isInView(customer, view))
    .toSorted((a, b) => compareTeamsCustomers(a, b));

  return {
    customers: await withMonths(new Date(), found.slice(offset, offset + limit)),
    status: "ready" as const,
    toDo: customers.filter(({ needs }) => needs.length > 0).length,
    total: found.length,
  };
}

/** Internal bridge for Admin's inbox, which checks staff itself. */
export async function countTeamsToDo(): Promise<{ count: number; oldest: Date | null }> {
  const customers = await readCustomers();
  const waiting = customers.filter(({ needs }) => needs.length > 0);

  const [oldest] = waiting
    .flatMap(({ needs }) => needs.flatMap((need) => ("since" in need ? [need.since] : [])))
    .toSorted((a, b) => Number(a) - Number(b));

  return { count: waiting.length, oldest: oldest ?? null };
}
