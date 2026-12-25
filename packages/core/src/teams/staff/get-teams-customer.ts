import "server-only";
import { and, db, desc, eq, gte, inArray, sql, sum, tables } from "@zoonk/db";
import { getIsoDay } from "@zoonk/utils/calendar-day";
import { getStartOfLocalDay } from "@zoonk/utils/time-zone";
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

/**
 * Each AI call is in one of the months, so they add up to what was saved: the one that charged for it, or else the
 * one it was made in. Months are the newest first, and the last has whatever came before it.
 */
async function readAiCosts(
  organizationId: string,
  months: readonly { id: string; startsAt: Date }[],
): Promise<Map<string, number>> {
  const oldest = months.at(-1);

  if (!oldest) {
    return new Map();
  }

  const { aiCalls, brandCharges } = tables;
  const ids = months.map(({ id }) => id);

  const madeIn = months.map(
    ({ id, startsAt }) => sql`WHEN ${gte(aiCalls.createdAt, startsAt)} THEN ${id}::uuid`,
  );

  const monthId = sql<string>`CASE WHEN ${inArray(brandCharges.periodId, ids)} THEN ${brandCharges.periodId} ${sql.join(madeIn, sql` `)} ELSE ${oldest.id}::uuid END`;

  const calls = db
    .select({ costUsd: aiCalls.costUsd, monthId: monthId.as("month_id") })
    .from(aiCalls)
    .leftJoin(
      brandCharges,
      and(
        eq(brandCharges.organizationId, organizationId),
        eq(brandCharges.kind, "ai"),
        eq(brandCharges.sourceKey, aiCalls.runId),
      ),
    )
    .where(eq(aiCalls.payerOrganizationId, organizationId))
    .as("calls");

  const costs = await db
    .select({ dollars: sum(calls.costUsd).mapWith(Number), id: calls.monthId })
    .from(calls)
    .groupBy(calls.monthId);

  return new Map(costs.map(({ dollars, id }) => [id, dollars ?? 0]));
}

async function readUse({
  now,
  organizationId,
  timeZone,
}: {
  now: Date;
  organizationId: string;
  timeZone: string;
}) {
  const periods = await db.query.brandPeriods.findMany({
    orderBy: { startsAt: "desc" },
    where: { organizationId },
  });

  const months = await readTeamMonths(db, { now, periods });

  const costs = await readAiCosts(
    organizationId,
    months.map(({ firstDay, id }) => ({
      id,
      startsAt: getStartOfLocalDay({ localDate: firstDay, timeZone }),
    })),
  );

  const periodOf = new Map(periods.map((period) => [period.id, period]));

  return months.slice(0, MONTHS_SHOWN).map((month) => {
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
    readUse({ now, organizationId: id, timeZone }),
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
