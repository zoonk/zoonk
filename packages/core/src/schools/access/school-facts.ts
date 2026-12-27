import "server-only";
import { type School, db, matching, sql, tables } from "@zoonk/db";
import { findPlans } from "../../contracts/find-plans";
import { type AiStop, readAiStop } from "../ai/ai-stop";
import { findPlace } from "../places/find-place";
import { type SchoolPlan, toSchoolPlan } from "../plans/school-plan";
import { type SchoolSettings, readSchoolSettings } from "../schools/school-settings";

declare const opened: unique symbol;

/** What a change needs to know of its school. Only this file makes one, from the school's own row. */
export type OpenSchool = { id: string; keepsRecords: boolean } & { [opened]: true };

export type SchoolFacts = OpenSchool &
  Pick<School, "color" | "crestUrl" | "kind" | "name" | "parentId" | "place" | "timeZone"> & {
    /** Set once a trial or a teacher alone has no AI left this month. Always null for a plan that's paid. */
    aiStop: AiStop | null;
    /** Our team knows who answers for its records, or for its network's. */
    isConfirmed: boolean;
    /** Its town or group. Null for one that's on its own. */
    networkName: string | null;
    /** Its own or its network's, now. */
    plan: SchoolPlan;
    settings: SchoolSettings;
  };

type SchoolRow = School & { parent: Pick<School, "confirmedAt" | "name"> | null };

function toFacts({ now, plan, row }: { now: Date; plan: SchoolPlan; row: SchoolRow }): SchoolFacts {
  const isConfirmed = Boolean(row.confirmedAt ?? row.parent?.confirmedAt);

  const facts: Omit<SchoolFacts, typeof opened> = {
    aiStop: readAiStop({ now, plan, stored: row.aiStop }),
    color: row.color,
    crestUrl: row.crestUrl,
    id: row.id,
    isConfirmed,
    // A place whose privacy law nobody read keeps no student records, whoever signed.
    keepsRecords: isConfirmed && findPlace({ code: row.place }).privacy !== undefined,
    kind: row.kind,
    name: row.name,
    networkName: row.parent?.name ?? null,
    parentId: row.parentId,
    place: row.place,
    plan,
    settings: readSchoolSettings(row.settings),
    timeZone: row.timeZone,
  };

  // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- The mark that only this file makes one.
  return facts as SchoolFacts;
}

async function readFacts(rows: readonly SchoolRow[]): Promise<SchoolFacts[]> {
  if (rows.length === 0) {
    return [];
  }

  const now = new Date();
  const holders = rows.map(({ id, parentId }) => ({ id, lenderId: parentId }));
  const plans = await findPlans({ holders, now, product: "schools" });

  return rows.map((row) =>
    toFacts({
      now,
      plan: toSchoolPlan({ now, plan: plans.get(row.id), timeZone: row.timeZone }),
      row,
    }),
  );
}

const WITH_NETWORK = { with: { parent: { columns: { confirmedAt: true, name: true } } } } as const;

/** The named schools, and for a network's people the schools inside it. */
export async function readSchoolsAndTheirs(ids: readonly string[]): Promise<SchoolFacts[]> {
  if (ids.length === 0) {
    return [];
  }

  const named = { in: [...ids] };

  return readFacts(
    await db.query.schools.findMany({
      ...WITH_NETWORK,
      where: { OR: [{ id: named }, { parentId: named }] },
    }),
  );
}

/** Every school there is, for the rare work that's owed to all of them. A network isn't one. */
export async function listSchoolIds(): Promise<string[]> {
  const rows = await db.query.schools.findMany({
    columns: { id: true },
    orderBy: { id: "asc" },
    where: { kind: { ne: "network" } },
  });

  return rows.map(({ id }) => id);
}

/** Every town or group, whose own office may give a test to all of its schools. */
export async function listNetworkIds(): Promise<string[]> {
  const rows = await db.query.schools.findMany({
    columns: { id: true },
    orderBy: { id: "asc" },
    where: { kind: "network" },
  });

  return rows.map(({ id }) => id);
}

/** The schools of one town or group. */
export async function listSchoolIdsIn(networkId: string): Promise<string[]> {
  const rows = await db.query.schools.findMany({
    columns: { id: true },
    orderBy: { id: "asc" },
    where: { parentId: networkId },
  });

  return rows.map(({ id }) => id);
}

/** Every place that has a school, for a phone typed with no country. */
export async function listSchoolPlaces(): Promise<string[]> {
  const rows = await db.selectDistinct({ place: tables.schools.place }).from(tables.schools);
  return rows.map(({ place }) => place);
}

/** The schools that wrote down this very phone or email, for its owner's way in. Never whose it is. */
export async function findSchoolsWithAddress(address: string): Promise<string[]> {
  const rows = (
    await db.execute<{ id: string }>(sql`
    SELECT find_schools_with_address(${address}) AS id`)
  ).rows;

  return rows.map(({ id }) => id);
}

/** The schools that wrote down this very email as a student's own. Never whose it is. */
export async function findSchoolsWithStudentEmail(address: string): Promise<string[]> {
  const rows = (
    await db.execute<{ id: string }>(sql`
    SELECT find_schools_with_student_email(${address}) AS id`)
  ).rows;

  return rows.map(({ id }) => id);
}

/** This school and every other one the same accounts open, for what's given once to a person. */
export async function listSchoolsOfItsPeople(id: string): Promise<string[]> {
  const logins = await db
    .selectDistinct({ schoolId: tables.schoolLogins.schoolId })
    .from(tables.schoolLogins)
    .where(matching.schoolLogins({ user: { schoolLogins: { schoolId: id } } }));

  return [...new Set([id, ...logins.map(({ schoolId }) => schoolId)])];
}

export async function readSchoolFacts(id: string): Promise<SchoolFacts | null> {
  const row = await db.query.schools.findFirst({ ...WITH_NETWORK, where: { id } });
  const [facts] = await readFacts(row ? [row] : []);
  return facts ?? null;
}
