import "server-only";
import { type BrandPeriod, db, desc, matching, sum, tables } from "@zoonk/db";
import { getIsoDay } from "@zoonk/utils/calendar-day";
import { isUuid } from "@zoonk/utils/uuid";
import { io } from "next/cache";
import { readHeldPlans } from "../../contracts/find-plans";
import { SHOWN_CONTRACT_FIELDS, toShownContract } from "../../contracts/shown-contract";
import { getStaffSessionUser } from "../../staff/_utils/staff-session";
import { readShownCeiling } from "../money/_utils/read-ceiling";
import { readTeamMonths } from "../money/_utils/read-team-month";
import { listTeamsStages, pickTeamsContract } from "./customer-row";
import { countTeams, readCompanies } from "./teams-customers-db";

const MONTHS_SHOWN = 12;

async function readAiCosts(
  organizationId: string,
  periods: readonly BrandPeriod[],
): Promise<Map<string, number>> {
  const costs = await Promise.all(
    periods.map(async ({ endsAt, id, startsAt }) => {
      const [spent] = await db
        .select({ dollars: sum(tables.aiCalls.costUsd).mapWith(Number) })
        .from(tables.aiCalls)
        .where(
          matching.aiCalls({
            createdAt: { gte: startsAt, lt: endsAt },
            payerOrganizationId: organizationId,
          }),
        );

      return [id, spent?.dollars ?? 0] as const;
    }),
  );

  return new Map(costs);
}

async function readUse(organizationId: string, now: Date) {
  const periods = await db.query.brandPeriods.findMany({
    limit: MONTHS_SHOWN,
    orderBy: { startsAt: "desc" },
    where: { organizationId },
  });

  const months = await readTeamMonths(db, { now, periods });

  const costs = await readAiCosts(organizationId, periods);
  const periodOf = new Map(periods.map((period) => [period.id, period]));

  return months.map((month) => {
    const period = periodOf.get(month.id);

    return {
      ...month,
      aiCostUsd: costs.get(month.id) ?? 0,
      isRunning: period?.closedAt === null && period.startsAt <= now && now < period.endsAt,
      perDollar: Number(period?.usdRate ?? 1),
    };
  });
}

/** Nobody in the company is reached from our side. */
export async function getTeamsCustomer(id: string) {
  const staff = await getStaffSessionUser();

  if (staff.status !== "ready") {
    return staff;
  }

  await io();
  const now = new Date();

  const [companies, organization, contracts, counts] = await Promise.all([
    readCompanies(db),
    isUuid(id)
      ? db.query.organizations.findFirst({
          columns: { id: true, logo: true, name: true },
          where: { id, kind: "teams" },
        })
      : null,
    isUuid(id)
      ? db.query.organizationContracts.findMany({
          ...SHOWN_CONTRACT_FIELDS,
          orderBy: (row) => [desc(row.startsOn), desc(row.createdAt)],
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
    db.query.users.findMany({
      columns: { id: true, name: true },
      where: { id: { in: staffIds.filter((staffId) => staffId !== null) } },
    }),
    readHeldPlans({ family: { headId: id, memberIds: [id] }, product: "teams" }),
    readUse(id, now),
    readShownCeiling(db, { now, organizationId: id }),
  ]);

  const stages = listTeamsStages(contracts, today);

  return {
    ceiling,
    company: { address, color, country, id, logo: organization.logo, name: organization.name },
    contracts: contracts.map((contract) => {
      const shown = toShownContract(contract, today);
      return { ...shown, stage: stages.get(contract.id) ?? shown.stage };
    }),
    currentId: pickTeamsContract(contracts, today)?.id ?? null,
    learned: counts.learned.get(id) ?? 0,
    months,
    names: Object.fromEntries(names.map((one) => [one.id, one.name])),
    people: counts.people.get(id) ?? 0,
    plans: plans
      // A card's plan that's over has nothing to stop.
      .filter(({ endsAt, provider }) => provider === "zoonk" || endsAt === null || endsAt > now)
      .map(({ endsAt, id: planId, plan, provider, startsAt }) => ({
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

export async function getTeamsRequest(id: string) {
  const staff = await getStaffSessionUser();

  if (staff.status !== "ready") {
    return staff;
  }

  const request = isUuid(id)
    ? await db.query.organizationContracts.findFirst({
        ...SHOWN_CONTRACT_FIELDS,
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
