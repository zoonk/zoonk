import "server-only";
import { type BrandPeriod, prisma } from "@zoonk/db";
import { normalizeString } from "@zoonk/utils/string";
import { io } from "next/cache";
import { cache } from "react";
import { listBillTerms } from "../../brands/billing/_utils/bill-terms";
import { getCeilingState } from "../../brands/billing/_utils/note-bill";
import { getStaffSessionUser } from "../../staff/_utils/staff-session";
import { readTeamMonths } from "../money/_utils/read-team-month";
import { TEAMS_PLAN } from "../money/_utils/teams-plan";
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

/** The months that run now, of these companies or of all. */
function listRunning(now: Date, organizationIds?: string[]): Promise<BrandPeriod[]> {
  return prisma.brandPeriod.findMany({
    where: {
      closedAt: null,
      endsAt: { gt: now },
      organization: { kind: "teams" },
      organizationId: organizationIds && { in: organizationIds },
      startsAt: { lte: now },
    },
  });
}

/** How close each is to our ceiling, which only holds whoever never paid a bill. */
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

  const terms = await listBillTerms(
    prisma,
    running.map(({ organizationId }) => organizationId),
  );

  return new Map(
    running.map((period) => {
      const own = terms.get(period.organizationId);
      return [period.organizationId, own ? getCeilingState({ period, terms: own }) : null] as const;
    }),
  );
}

async function withMonths(
  now: Date,
  customers: readonly TeamsCustomer[],
): Promise<ListedTeamsCustomer[]> {
  const periods = await listRunning(
    now,
    customers.map(({ id }) => id),
  );

  const months = await readTeamMonths(prisma, { now, periods });
  const byId = new Map(months.map((month) => [month.id, month]));

  const byCompany = new Map(
    periods.map(({ id, organizationId }) => [organizationId, byId.get(id)]),
  );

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

  const companies = await readCompanies(prisma);

  const [organizations, contracts, cards, counts, ceilings] = await Promise.all([
    prisma.organization.findMany({
      select: { id: true, logo: true, name: true },
      where: { kind: "teams" },
    }),
    prisma.organizationContract.findMany({
      include: { payments: { select: { dueOn: true, paidOn: true }, where: { paidOn: null } } },
      where: { product: "teams", state: { not: "declined" } },
    }),
    prisma.subscription.findMany({
      orderBy: { periodStart: "desc" },
      where: { plan: TEAMS_PLAN.name, provider: "stripe" },
    }),
    countTeams(now),
    readCeilings(now, companies),
  ]);

  const looks = new Map(organizations.map((organization) => [organization.id, organization]));

  const customers = companies.flatMap(({ color, country, organizationId: id, timeZone }) => {
    const look = looks.get(id);

    return look
      ? [
          toTeamsCustomer({
            card: cards.find(({ referenceId }) => referenceId === id),
            company: {
              ceiling: ceilings.get(id) ?? null,
              color,
              country,
              id,
              learned: counts.learned.get(id) ?? 0,
              logo: look.logo,
              name: look.name,
              people: counts.people.get(id) ?? 0,
              timeZone,
              trainings: counts.trainings.get(id) ?? 0,
            },
            contracts: contracts.filter(({ organizationId }) => organizationId === id),
            now,
          }),
        ]
      : [];
  });

  const requests = contracts.filter(({ organizationId }) => organizationId === null);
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

/** Every company of Teams, however it pays, with what needs our team first. */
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
