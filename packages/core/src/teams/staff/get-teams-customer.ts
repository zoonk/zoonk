import "server-only";
import { prisma } from "@zoonk/db";
import { getIsoDay } from "@zoonk/utils/calendar-day";
import { isUuid } from "@zoonk/utils/uuid";
import { io } from "next/cache";
import { pickContract } from "../../contracts/contract-needs";
import { readHeldPlans } from "../../contracts/find-plans";
import { SHOWN_CONTRACT_FIELDS, toShownContract } from "../../contracts/shown-contract";
import { getStaffSessionUser } from "../../staff/_utils/staff-session";
import { readShownCeiling } from "../money/_utils/read-ceiling";
import { type TeamMonth, readTeamMonth } from "../money/_utils/read-team-month";
import { getTeamsStage } from "./customer-row";
import { countTeams, readCompanies } from "./teams-customers-db";

const MONTHS_SHOWN = 12;

/** What the AI of each month cost us, in dollars, from the ledger of calls. */
async function readAiCosts(
  organizationId: string,
  months: readonly TeamMonth[],
): Promise<Map<string, number>> {
  const costs = await Promise.all(
    months.map(async ({ endsAt, id, startsAt }) => {
      const { _sum } = await prisma.aiCall.aggregate({
        _sum: { costUsd: true },
        where: { createdAt: { gte: startsAt, lt: endsAt }, payerOrganizationId: organizationId },
      });

      return [id, _sum.costUsd ?? 0] as const;
    }),
  );

  return new Map(costs);
}

async function readUse(organizationId: string, now: Date) {
  const periods = await prisma.brandPeriod.findMany({
    orderBy: { startsAt: "desc" },
    take: MONTHS_SHOWN,
    where: { organizationId },
  });

  const months = await Promise.all(periods.map((period) => readTeamMonth(prisma, { now, period })));

  const costs = await readAiCosts(organizationId, months);

  return months.map((month, index) => ({
    ...month,
    aiCostUsd: costs.get(month.id) ?? 0,
    isRunning: periods[index]?.closedAt === null,
    /** What a dollar was that month, to set what they pay beside what their AI costs us. */
    perDollar: Number(periods[index]?.usdRate ?? 1),
  }));
}

/** One company: what was agreed, what came in and what it costs us. Nobody in it is reached from our side. */
export async function getTeamsCustomer(id: string) {
  const staff = await getStaffSessionUser();

  if (staff.status !== "ready") {
    return staff;
  }

  await io();
  const now = new Date();

  const [companies, organization, contracts, counts] = await Promise.all([
    readCompanies(prisma),
    isUuid(id)
      ? prisma.organization.findFirst({
          select: { id: true, logo: true, name: true },
          where: { id, kind: "teams" },
        })
      : null,
    isUuid(id)
      ? prisma.organizationContract.findMany({
          include: SHOWN_CONTRACT_FIELDS,
          orderBy: [{ startsOn: "desc" }, { createdAt: "desc" }],
          where: { organizationId: id, product: "teams" },
        })
      : [],
    countTeams(now),
  ]);

  const company = companies.find(({ organizationId }) => organizationId === id);

  if (!company || !organization) {
    return { status: "notFound" as const };
  }

  const { address, color, country, timeZone } = company;
  const today = getIsoDay({ now, timeZone });

  const staffIds = contracts.flatMap(({ endedById, givenById, payments }) => [
    endedById,
    givenById,
    ...payments.map(({ saidById }) => saidById),
  ]);

  const [names, plans, months, ceiling] = await Promise.all([
    prisma.user.findMany({
      select: { id: true, name: true },
      where: { id: { in: staffIds.filter((staffId) => staffId !== null) } },
    }),
    readHeldPlans({ organizationIds: [id], product: "teams" }),
    readUse(id, now),
    readShownCeiling(prisma, { now, organizationId: id }),
  ]);

  return {
    /** Ours, while it never paid a bill. */
    ceiling,
    company: { address, color, country, id, logo: organization.logo, name: organization.name },
    contracts: contracts.map((contract) => ({
      ...toShownContract(contract, today),
      stage: getTeamsStage(contract, today),
    })),
    currentId: pickContract(contracts, today)?.id ?? null,
    learned: counts.learned.get(id) ?? 0,
    months,
    names: Object.fromEntries(names.map((one) => [one.id, one.name])),
    people: counts.people.get(id) ?? 0,
    plans: plans.map(({ endsAt, id: planId, plan, provider, startsAt }) => ({
      covers: [],
      endsOn: endsAt && getIsoDay({ now: new Date(endsAt.getTime() - 1), timeZone }),
      id: planId,
      isCard: provider !== "zoonk",
      isCardStoppedHere: true,
      isLent: false,
      isOwn: true,
      plan,
      signer: organization.name,
      startsOn: getIsoDay({ now: startsAt, timeZone }),
    })),
    status: "ready" as const,
    today,
  };
}

export type TeamsCustomerDetail = Extract<
  Awaited<ReturnType<typeof getTeamsCustomer>>,
  { status: "ready" }
>;

/** Somebody who asked to talk before they had a company here. */
export async function getTeamsRequest(id: string) {
  const staff = await getStaffSessionUser();

  if (staff.status !== "ready") {
    return staff;
  }

  const request = isUuid(id)
    ? await prisma.organizationContract.findFirst({
        include: SHOWN_CONTRACT_FIELDS,
        where: { id, product: "teams" },
      })
    : null;

  if (!request) {
    return { status: "notFound" as const };
  }

  const { createdAt, organizationId } = request;

  return organizationId
    ? { organizationId, status: "opened" as const }
    : {
        request: toShownContract(request, getIsoDay({ now: createdAt, timeZone: "UTC" })),
        status: "ready" as const,
      };
}
