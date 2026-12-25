import "server-only";
import { type Filter, foundRow, matching, sql, tables } from "@zoonk/db";
import { AREA_NAMES, type SchoolAction, type SchoolArea } from "../access/areas";
import { refuse } from "../access/define-school-capability";
import { type SchoolsDb } from "../access/in-schools";
import { type RoleAccess, getRoleAccess } from "../access/roles";
import { type SchoolFacts } from "../access/school-facts";
import { readSchoolSettings } from "../schools/school-settings";
import { type RoleSchool, TOWN_ROLE, getSchoolRole, givesMoreThanOwn } from "./role-list";

export type May = (action: SchoolAction, area: SchoolArea) => boolean;

/** All that this person may do in the school, whichever of their roles gives it. */
export function getOwnAccess(may: May): RoleAccess {
  return Object.fromEntries(
    AREA_NAMES.flatMap((area): [SchoolArea, SchoolAction][] => {
      if (may("change", area)) {
        return [[area, "change"]];
      }

      return may("see", area) ? [[area, "see"]] : [];
    }),
  );
}

export function mustNotGiveMore({
  after,
  before = {},
  may,
  role,
}: {
  after: RoleAccess;
  before?: RoleAccess;
  may: May;
  role: string;
}): void {
  // A town's office reaches every school in it, and nobody inside the town's own does. So theirs is cut
  // down here or put back as it came, and never goes further.
  const isPastTown =
    role === TOWN_ROLE &&
    givesMoreThanOwn({ after, before, own: getRoleAccess({ changes: {}, role }) });

  if (isPastTown || givesMoreThanOwn({ after, before, own: getOwnAccess(may) })) {
    refuse("notYours");
  }
}

/**
 * Changes to roles take turns in a school, and each reads the settings the last one left. So two people who
 * take each other's right away at the same moment don't both succeed.
 */
export async function holdRoles({
  db,
  school,
}: {
  db: SchoolsDb;
  school: SchoolFacts;
}): Promise<RoleSchool> {
  await db.execute(sql`SELECT 1 FROM schools WHERE id = ${school.id}::uuid FOR NO KEY UPDATE`);

  const { settings } = foundRow(
    await db.query.schools.findFirst({ columns: { settings: true }, where: { id: school.id } }),
  );

  return { kind: school.kind, settings: readSchoolSettings(settings) };
}

export function liveRole(now: Date) {
  return {
    OR: [{ endsAt: { isNull: true } }, { endsAt: { gt: now } }],
    startsAt: { lte: now },
  } satisfies Filter<"schoolRoles">;
}

/** Whether somebody who signs in can change roles here. */
export async function canSomeoneGiveRoles({
  db,
  now,
  school,
}: {
  db: SchoolsDb;
  now: Date;
  school: RoleSchool;
}): Promise<boolean> {
  const held = await db
    .selectDistinctOn([tables.schoolRoles.role], { role: tables.schoolRoles.role })
    .from(tables.schoolRoles)
    .where(matching.schoolRoles({ ...liveRole(now), person: { logins: true }, reach: "school" }));

  return held.some(({ role }) => getSchoolRole({ role, school }).access.roles === "change");
}

/** Somebody who signs in must still be able to change roles, or nobody ever could again. */
export async function mustKeepSomeone(
  school: Parameters<typeof canSomeoneGiveRoles>[0],
): Promise<void> {
  if (!(await canSomeoneGiveRoles(school))) {
    refuse("lastOne");
  }
}
