import "server-only";
import { type Filter, foundRow, matching, sql, tables } from "@zoonk/db";
import { addIsoDays, getIsoDay } from "@zoonk/utils/calendar-day";
import { AREA_NAMES, type SchoolAction, type SchoolArea } from "../access/areas";
import { refuse } from "../access/define-school-capability";
import { type SchoolsDb } from "../access/in-schools";
import { type RoleAccess, getRoleAccess } from "../access/roles";
import { type SchoolFacts } from "../access/school-facts";
import { toInstant } from "../day/school-time";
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
    givesMoreThanOwn({ after, before, own: getRoleAccess({ role, roles: {} }) });

  // Bringing schools is only ever the office's, so whoever puts the office back has none of it to give.
  const own: RoleAccess = {
    ...getOwnAccess(may),
    ...(role === TOWN_ROLE && { schools: "change" }),
  };

  if (isPastTown || givesMoreThanOwn({ after, before, own })) {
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

type Asked = { db: SchoolsDb; now: Date; school: RoleSchool };

/** A role ends with its last day, by the school's own clock. */
export function toRoleEnd({ endsOn, timeZone }: { endsOn: string; timeZone: string }): Date {
  return toInstant({ day: addIsoDays({ day: endsOn, days: 1 }), time: "00:00", timeZone });
}

/** The last day somebody has a role, whether it ends by itself at midnight or was taken away at noon. */
export function toLastDay({ endsAt, timeZone }: { endsAt: Date; timeZone: string }): string {
  return getIsoDay({ now: new Date(endsAt.getTime() - 1), timeZone });
}

/** Whether somebody who signs in, or this very account, can change roles here. */
export async function canSomeoneGiveRoles({
  db,
  isLasting = false,
  now,
  school,
  userId,
}: Asked & {
  /** Not counting whoever has a last day, since nobody could after it. */
  isLasting?: boolean;
  userId?: string;
}): Promise<boolean> {
  const held = await db
    .selectDistinctOn([tables.schoolRoles.role], { role: tables.schoolRoles.role })
    .from(tables.schoolRoles)
    .where(
      matching.schoolRoles({
        ...liveRole(now),
        ...(isLasting && { endsAt: { isNull: true } }),
        person: { logins: userId ? { userId } : true },
        reach: "school",
      }),
    );

  return held.some(({ role }) => getSchoolRole({ role, school }).access.roles === "change");
}

/** Somebody who signs in must still be able to change roles, or nobody ever could again. */
export async function mustKeepSomeone(asked: Asked): Promise<void> {
  if (!(await canSomeoneGiveRoles({ ...asked, isLasting: true }))) {
    refuse("lastOne");
  }
}
