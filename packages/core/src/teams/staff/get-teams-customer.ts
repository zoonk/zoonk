import "server-only";
import { BILL_CURRENCIES, getBillCurrency } from "@zoonk/company-prices/bill-currencies";
import { and, db, eq, gte, inArray, sql, sum, tables } from "@zoonk/db";
import { toIsoDay } from "@zoonk/utils/calendar-day";
import { getDateInTimeZone, getStartOfLocalDay } from "@zoonk/utils/time-zone";
import { isUuid } from "@zoonk/utils/uuid";
import { io } from "next/cache";
import { findCard } from "../../contracts/card";
import { getLastDays } from "../../contracts/contract";
import { listHeldPlans } from "../../contracts/held-plans";
import { findFirstStart } from "../../contracts/plan-changes";
import { readRequest } from "../../contracts/read-contracts";
import { getStaffSessionUser } from "../../staff/_utils/staff-session";
import { readShownCeiling } from "../money/_utils/read-ceiling";
import { countSoFar, readTeamMonths } from "../money/_utils/read-team-month";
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
    ({ id, startsAt }) => sql`WHEN ${gte(aiCalls.createdAt, startsAt)} THEN ${id}::text`,
  );

  const monthId = sql<string>`CASE WHEN ${inArray(sql`${brandCharges.periodId}::text`, ids)} THEN ${brandCharges.periodId}::text ${sql.join(madeIn, sql` `)} ELSE ${oldest.id}::text END`;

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
  const { months, plans } = await readTeamMonths(db, { now, organizationIds: [organizationId] });

  const costs = await readAiCosts(
    organizationId,
    months.map(({ firstDay, id }) => ({
      id,
      startsAt: getStartOfLocalDay({ localDate: firstDay, timeZone }),
    })),
  );

  return {
    months: months.map((month) => ({ ...month, aiCostUsd: costs.get(month.id) ?? 0 })),
    plans,
  };
}

/** Nobody in the company is reached from our side. */
export async function getTeamsCustomer(id: string) {
  const staff = await getStaffSessionUser();

  if (staff.status !== "ready") {
    return staff;
  }

  await io();
  const now = new Date();

  const [companies, organization, counts] = await Promise.all([
    readCompanies(db),
    isUuid(id)
      ? db.query.organizations.findFirst({
          columns: { id: true, logo: true, name: true },
          where: { id, kind: "teams" },
        })
      : null,
    countTeams(now),
  ]);

  const company = companies.find(({ organizationId }) => organizationId === id);

  if (!company || !organization) {
    return { status: "notFound" as const };
  }

  const { address, color, country, currency, timeZone } = company;

  const [{ months, plans }, ceiling] = await Promise.all([
    readUse({ now, organizationId: id, timeZone }),
    readShownCeiling(db, { now, organizationId: id }),
  ]);

  const { cards, contracts } = plans;
  const held = listHeldPlans(plans);

  const staffIds = contracts.flatMap(({ endedById, givenById, payments }) => [
    endedById,
    givenById,
    ...payments.map(({ saidById }) => saidById),
  ]);

  const names = await db.query.users.findMany({
    columns: { id: true, name: true },
    where: { id: { in: staffIds.filter((staffId) => staffId !== null) } },
  });

  const today = getDateInTimeZone({ date: now, timeZone });

  return {
    /** The plan it pays for by itself, unless it's over. */
    card: findCard(cards),
    ceiling,
    company: {
      address,
      color,
      country,
      currency: BILL_CURRENCIES.find((code) => code === currency) ?? getBillCurrency(country),
      id,
      logo: organization.logo,
      name: organization.name,
    },
    contracts: contracts.map((contract) => ({
      ...contract,
      lastDays: getLastDays(contract, today),
      soFar: countSoFar(contract, { months, today }),
    })),
    firstStart: toIsoDay(findFirstStart(held, today)),
    learned: counts.learned.get(id) ?? 0,
    months: months.filter(({ isUnpaid }, index) => isUnpaid || index < MONTHS_SHOWN),
    names: Object.fromEntries(names.map((one) => [one.id, one.name])),
    people: counts.people.get(id) ?? 0,
    plans: held.map((plan) => ({ ...plan, signer: organization.name })),
    status: "ready" as const,
    today: toIsoDay(today),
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

  await io();

  const request = isUuid(id) ? await readRequest(id, { now: new Date(), product: "teams" }) : null;

  if (!request) {
    return { status: "notFound" as const };
  }

  const { organizationId } = request;

  return organizationId
    ? { organizationId, status: "opened" as const }
    : { request, status: "ready" as const };
}
