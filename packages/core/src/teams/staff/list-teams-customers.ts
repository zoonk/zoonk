import "server-only";
import { type BrandPeriod, prisma } from "@zoonk/db";
import { normalizeString } from "@zoonk/utils/string";
import { io } from "next/cache";
import { cache } from "react";
import { getStaffSessionUser } from "../../staff/_utils/staff-session";
import { readShownCeiling } from "../money/_utils/read-ceiling";
import { readTeamMonth } from "../money/_utils/read-team-month";
import { TEAMS_PLAN } from "../money/_utils/teams-plan";
import {
  type StoredTeamsCompany,
  type TeamsCustomer,
  compareTeamsCustomers,
  toTeamsCustomer,
  toTeamsRequest,
} from "./customer-row";
import { countTeams, readCompanies } from "./teams-customers-db";

export const TEAMS_VIEWS = ["todo", "all", "alone", "active", "ended"] as const;
export type TeamsView = (typeof TEAMS_VIEWS)[number];

type Running = Pick<StoredTeamsCompany, "ceiling"> & {
  month: NonNullable<StoredTeamsCompany["month"]>;
};

async function readMonths(now: Date): Promise<Map<string, Running>> {
  const running = await prisma.brandPeriod.findMany({
    where: {
      closedAt: null,
      endsAt: { gt: now },
      organization: { kind: "teams" },
      startsAt: { lte: now },
    },
  });

  const months = await Promise.all(
    running.map(async (period: BrandPeriod) => {
      const { organizationId } = period;

      const [{ currency, totalCents }, ceiling] = await Promise.all([
        readTeamMonth(prisma, { now, period }),
        readShownCeiling(prisma, { now, organizationId }),
      ]);

      return [
        organizationId,
        { ceiling: ceiling?.state ?? null, month: { cents: totalCents, currency } },
      ] as const;
    }),
  );

  return new Map(months);
}

const readCustomers = cache(async (): Promise<TeamsCustomer[]> => {
  await io();
  const now = new Date();

  const [companies, organizations, contracts, cards, counts, months] = await Promise.all([
    readCompanies(prisma),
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
    readMonths(now),
  ]);

  const looks = new Map(organizations.map((organization) => [organization.id, organization]));

  const customers = companies.flatMap(({ color, country, organizationId: id, timeZone }) => {
    const look = looks.get(id);

    return look
      ? [
          toTeamsCustomer({
            card: cards.find(({ referenceId }) => referenceId === id),
            company: {
              ceiling: months.get(id)?.ceiling ?? null,
              color,
              country,
              id,
              learned: counts.learned.get(id) ?? 0,
              logo: look.logo,
              month: months.get(id)?.month ?? null,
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
    customers: found.slice(offset, offset + limit),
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
