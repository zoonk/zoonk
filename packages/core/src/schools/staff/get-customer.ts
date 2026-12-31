import "server-only";
import { type OrganizationContract, asc, db, desc, sql } from "@zoonk/db";
import { getIsoDay, toIsoDay } from "@zoonk/utils/calendar-day";
import { isUuid } from "@zoonk/utils/uuid";
import { io } from "next/cache";
import { pickContract } from "../../contracts/contract-needs";
import { findPlan, readHeldPlans } from "../../contracts/find-plans";
import { SHOWN_CONTRACT_FIELDS, toShownContract } from "../../contracts/shown-contract";
import { getStaffSessionUser } from "../../staff/_utils/staff-session";
import { readLeaders } from "../roles/leaders";
import { readAiMonth } from "./ai-month";
import { sumStudents } from "./customer-row";
import { readMonthlyUse } from "./monthly-use";
import { readAdmissions } from "./read-admissions";

function findRequest(id: string) {
  return db.query.organizationContracts
    .findFirst({ ...SHOWN_CONTRACT_FIELDS, where: { id, product: "schools" } })
    .then((row) => row ?? null);
}

/** The names of our team in a customer's history. */
async function readStaffNames(ids: readonly (string | null)[]): Promise<Record<string, string>> {
  const users = await db.query.users.findMany({
    columns: { id: true, name: true },
    where: { id: { in: ids.filter((id) => id !== null) } },
  });

  return Object.fromEntries(users.map(({ id, name }) => [id, name]));
}

function listStaffIds(contracts: readonly OrganizationContract[]): (string | null)[] {
  return contracts.flatMap(({ endedById, givenById }) => [endedById, givenById]);
}

async function readSchool(id: string) {
  const [school, contracts] = await Promise.all([
    db.query.schools.findFirst({
      columns: { settings: false },
      where: { id },
      with: {
        agreements: { orderBy: { createdAt: "desc" } },
        officialSchool: true,
        parent: { columns: { confirmedAt: true, id: true, name: true } },
        schools: {
          columns: { settings: false },
          orderBy: (row) => [asc(row.name), asc(row.id)],
          with: { agreements: { orderBy: { createdAt: "desc" } }, officialSchool: true },
        },
      },
    }),
    db.query.organizationContracts.findMany({
      ...SHOWN_CONTRACT_FIELDS,
      orderBy: (row) => [desc(row.startsOn), desc(row.createdAt)],
      where: { organizationId: id, product: "schools" },
    }),
  ]);

  return school && { contracts, school };
}

type StoredSchool = NonNullable<Awaited<ReturnType<typeof readSchool>>>["school"];

/** Who says they answer for a school's records, waiting for us to call its official contact. */
function toAgreements({ agreements, id, name, officialSchool }: StoredSchool["schools"][number]) {
  return agreements.map((agreement) => ({
    ...agreement,
    official: officialSchool,
    school: { id, name },
  }));
}

/** Whoever asked to get into a school with nobody in it, waiting for us to call the school. */
async function readJoins(schools: readonly StoredSchool["schools"][number][]) {
  const asked = schools.flatMap(({ id, joinAskedAt, joinAskedById, name, officialSchool }) =>
    joinAskedAt && joinAskedById
      ? [
          {
            askedAt: joinAskedAt,
            official: officialSchool,
            school: { id, name },
            userId: joinAskedById,
          },
        ]
      : [],
  );

  const users = await db.query.users.findMany({
    columns: { email: true, id: true, name: true },
    where: { id: { in: asked.map(({ userId }) => userId) } },
  });

  return asked.map((one) => {
    const user = users.find(({ id }) => id === one.userId);
    return { ...one, email: user?.email ?? null, name: user?.name.trim() || user?.email || null };
  });
}

/**
 * One customer: what was agreed, what came in and who to call. Its schools are counts here. A student's
 * records aren't reached from our side.
 */
export async function getSchoolCustomer(id: string) {
  const staff = await getStaffSessionUser();

  if (staff.status !== "ready") {
    return staff;
  }

  const found = isUuid(id) ? await readSchool(id) : null;

  if (!found) {
    return { status: "notFound" as const };
  }

  await io();
  const { contracts, school } = found;
  const { officialSchool, parent, schools } = school;
  const now = new Date();
  const today = getIsoDay({ now, timeZone: school.timeZone });
  const inside = school.kind === "network" ? schools : [school];

  const names = await readStaffNames([
    ...listStaffIds(contracts),
    ...contracts.flatMap(({ payments }) => payments.map(({ saidById }) => saidById)),
    ...[school, ...schools].flatMap((one) => one.agreements.map(({ checkedById }) => checkedById)),
  ]);

  const holder = { id: school.id, lenderId: parent?.id ?? null };

  const [plan, joins, leaders, plans, admissions] = await Promise.all([
    findPlan({ holder, now, product: "schools" }),
    readJoins([school, ...schools]),
    readLeaders([school.id, ...schools.map((one) => one.id)]),
    readPlans({ parent, school }),
    school.kind === "solo" ? readAdmissions(school) : [],
  ]);

  return {
    /** What a teacher alone asked, the last one first. */
    admissions,
    agreements: [school, ...schools].flatMap((one) => toAgreements(one)),
    contracts: contracts.map((contract) => toShownContract(contract, today)),
    /** The contract the page is about. Null while a card or its network's plan runs. */
    currentId: pickContract(contracts, plan)?.id ?? null,
    currentPlanId: plan.current?.id ?? null,
    joins,
    leaders,
    names,
    plans,
    school: {
      color: school.color,
      confirmedAt: school.confirmedAt,
      crestUrl: school.crestUrl,
      id: school.id,
      kind: school.kind,
      name: school.name,
      official: officialSchool,
      parent,
      place: school.place,
    },
    schools: schools.map(({ confirmedAt, id: schoolId, monthlyUse: use, name }) => ({
      id: schoolId,
      isConfirmed: Boolean(confirmedAt ?? school.confirmedAt),
      name,
      students: readMonthlyUse(use)[0]?.students ?? null,
    })),
    status: "ready" as const,
    students: sumStudents(inside),
    studentsCovered: sumStudents(inside, plan.current?.coveredIds),
    today,
  };
}

/**
 * Every plan a new one for this customer could meet: its own, its schools' and what its network lends it.
 * Days are the customer's own.
 */
async function readPlans({
  parent,
  school,
}: {
  parent: { id: string; name: string } | null;
  school: { id: string; name: string; schools: { id: string; name: string }[]; timeZone: string };
}) {
  const { id, schools, timeZone } = school;
  const known = [school, ...schools, ...(parent ? [parent] : [])];

  const plans = await readHeldPlans({
    organizationIds: known.map((one) => one.id),
    product: "schools",
  });

  return plans
    .filter(
      ({ coveredIds, referenceId }) =>
        referenceId !== parent?.id || coveredIds.length === 0 || coveredIds.includes(id),
    )
    .map(({ coveredIds, endsAt, id: planId, plan, provider, referenceId, startsAt }) => ({
      /** Empty for all of theirs. */
      covers: referenceId !== id && referenceId !== parent?.id ? [referenceId] : coveredIds,
      endsOn: endsAt && getIsoDay({ now: new Date(endsAt.getTime() - 1), timeZone }),
      id: planId,
      isCard: provider !== "zoonk",
      isLent: referenceId === parent?.id,
      isOwn: referenceId === id,
      plan,
      signer: known.find((one) => one.id === referenceId)?.name ?? "",
      startsOn: getIsoDay({ now: startsAt, timeZone }),
    }));
}

export type SchoolCustomerDetail = Extract<
  Awaited<ReturnType<typeof getSchoolCustomer>>,
  { status: "ready" }
>;

/** Somebody who asked to talk before they had a school here. */
export async function getContractRequest(id: string) {
  const staff = await getStaffSessionUser();

  if (staff.status !== "ready") {
    return staff;
  }

  const request = isUuid(id) ? await findRequest(id) : null;

  if (!request) {
    return { status: "notFound" as const };
  }

  const { createdAt, organizationId, state } = request;

  return organizationId
    ? { isWaiting: state === "asked", organizationId, status: "opened" as const }
    : { request: toShownContract(request, toIsoDay(createdAt)), status: "ready" as const };
}

/** What each of a customer's schools did, month by month, and what its own AI cost, shared content left out. */
export async function getCustomerUse({ id, months }: { id: string; months: number }) {
  const staff = await getStaffSessionUser();

  if (staff.status !== "ready" || !isUuid(id)) {
    return { status: "notFound" as const };
  }

  const schools = await db.query.schools.findMany({
    columns: { id: true, monthlyUse: true, name: true },
    orderBy: (row) => [asc(row.name), asc(row.id)],
    where: { OR: [{ id, kind: { ne: "network" } }, { parentId: id }] },
  });

  await io();
  const now = new Date();
  const since = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - months + 1, 1));

  const costs = (
    await db.execute<{ cost: number; month: string; schoolId: string }>(sql`
    SELECT organization_id AS "schoolId", to_char(day, 'YYYY-MM') AS month, sum(cost_usd)::float AS cost
    FROM school_ai_days
    WHERE organization_id = ANY (${sql.param(schools.map((school) => school.id))}::uuid[])
      AND day >= ${since}::date
    GROUP BY 1, 2`)
  ).rows;

  const holder = await db.query.schools.findFirst({
    columns: { id: true },
    where: { id },
    with: { parent: { columns: { id: true } } },
  });

  const { current } = await findPlan({
    holder: { id, lenderId: holder?.parent?.id ?? null },
    now,
    product: "schools",
  });

  return {
    ai: await readAiMonth({
      now,
      // One lent by its network is the network's to pay.
      planId: current?.referenceId === id ? current.id : null,
      schoolIds: schools.map((school) => school.id),
    }),
    costs,
    schools: schools.map(({ monthlyUse, ...school }) => ({
      ...school,
      months: readMonthlyUse(monthlyUse).slice(0, months),
    })),
    status: "ready" as const,
  };
}
