import { type SchoolKind } from "@zoonk/db";
import { SCHOOL_AREAS, type SchoolAction, type SchoolArea } from "../access/areas";
import { type ReadyRole, type RoleAccess, getRoleAccess } from "../access/roles";
import { type SchoolSettings } from "../schools/school-settings";

/** What someone with a role is given it for: some classes, some students, or the whole school. */
export const ROLE_REACHES = ["classes", "school", "students"] as const;
export type RoleReach = (typeof ROLE_REACHES)[number];

/** The one role that reaches a town's schools. Our team gives it, once we know who runs the town. */
export const TOWN_ROLE = "townOffice" satisfies ReadyRole;

const READY_BY_KIND: Record<SchoolKind, readonly ReadyRole[]> = {
  network: ["townOffice", "principal"],
  school: ["teacher", "substitute", "coordinator", "counselor", "office", "finance", "principal"],
  solo: ["teacherAlone"],
};

const OF_CLASSES: readonly string[] = ["substitute", "teacher"] satisfies ReadyRole[];

export type SchoolRoleShape = {
  access: RoleAccess;
  /** Only a role the school made has one. */
  name: string | null;
  reach: RoleReach;
  role: string;
};

export type RoleSchool = { kind: SchoolKind; settings: SchoolSettings };

function getChanges({ roles }: SchoolSettings): Partial<Record<string, RoleAccess>> {
  return Object.fromEntries(Object.entries(roles).map(([role, { access }]) => [role, access]));
}

export function isReadyRole({ kind, role }: { kind: SchoolKind; role: string }): boolean {
  const ready: readonly string[] = READY_BY_KIND[kind];
  return ready.includes(role);
}

export function getSchoolRole({
  role,
  school,
}: {
  role: string;
  school: RoleSchool;
}): SchoolRoleShape {
  const own = school.settings.roles[role];

  return {
    access: getRoleAccess({ changes: getChanges(school.settings), role }),
    name: own?.name ?? null,
    reach: own?.reach ?? (OF_CLASSES.includes(role) ? "classes" : "school"),
    role,
  };
}

/** The ready-made ones for this kind of school, then the ones it made. */
export function listSchoolRoles(school: RoleSchool): SchoolRoleShape[] {
  const own = Object.keys(school.settings.roles).filter(
    (role) => !isReadyRole({ kind: school.kind, role }),
  );

  return [...READY_BY_KIND[school.kind], ...own].map((role) => getSchoolRole({ role, school }));
}

const LEVELS: Record<SchoolAction | "none", number> = { change: 2, none: 0, see: 1 };

const AREAS = Object.keys(SCHOOL_AREAS).filter((area): area is SchoolArea => area in SCHOOL_AREAS);

function getLevel(access: RoleAccess, area: SchoolArea): number {
  return LEVELS[access[area] ?? "none"];
}

/** Whether `after` opens an area further than `before` did, and further than `own` goes. */
export function givesMoreThanOwn({
  after,
  before,
  own,
}: {
  after: RoleAccess;
  before: RoleAccess;
  own: RoleAccess;
}): boolean {
  return AREAS.some(
    (area) =>
      getLevel(after, area) > getLevel(before, area) && getLevel(after, area) > getLevel(own, area),
  );
}
