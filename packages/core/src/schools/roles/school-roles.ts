import { randomUUID } from "node:crypto";
import { eq, foundRow, matching, tables } from "@zoonk/db";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { defineSchoolChange, defineSchoolRead, refuse } from "../access/define-school-capability";
import { type SchoolsDb } from "../access/in-schools";
import { type RoleAccess } from "../access/roles";
import { NAME_PARTS, getFullName } from "../day/shown-name";
import { type SchoolSettings, roleAccessSchema } from "../schools/school-settings";
import { JOB_COLUMNS, jobSchema, nameJobs } from "./jobs";
import {
  ROLE_REACHES,
  type RoleSchool,
  getSchoolRole,
  isReadyRole,
  listSchoolRoles,
} from "./role-list";
import {
  type May,
  getOwnAccess,
  holdRoles,
  liveRole,
  mustKeepSomeone,
  mustNotGiveMore,
  toLastDay,
} from "./role-rules";

const MAX_NAME = 60;
const MOST_ROLES = 40;

const holderSchema = z.object({
  hasLogin: z.boolean(),
  /** Their classes and subjects in it, when it's for some. */
  jobs: z.array(jobSchema),
  /** The day the last of it ends by itself. */
  lastDay: z.iso.date().nullable(),
  name: z.string(),
  /** Whose page has their jobs, and what changes them. */
  personId: z.string(),
  /** Whom they help with it, one by one. */
  students: z.array(z.string()),
});

const roleSchema = z.object({
  access: roleAccessSchema,
  isChanged: z.boolean(),
  isOurs: z.boolean(),
  name: z.string().nullable(),
  people: z.array(holderSchema),
  reach: z.enum(ROLE_REACHES),
  role: z.string(),
});

/** Who sees what: each role, how far it goes, and who has it now. */
export const seeRoles = defineSchoolRead({
  area: "roles",
  input: z.strictObject({ schoolId: uuidSchema() }),
  name: "seeRoles",
  output: z.object({
    canChange: z.boolean(),
    /** What this reader could give someone, since nobody gives what they don't have. */
    own: roleAccessSchema,
    roles: z.array(roleSchema),
  }),
  run: async ({ db, may, now, school }) => {
    const held = await db.query.schoolRoles.findMany({
      columns: { ...JOB_COLUMNS.columns, endsAt: true },
      // oxlint-disable-next-line zoonk/ordered-sort, sort-keys -- A related table's column can't be in a list.
      orderBy: { person: { searchName: "asc" }, createdAt: "asc" },
      where: liveRole(now),
      with: {
        ...JOB_COLUMNS.with,
        person: { ...NAME_PARTS, with: { logins: { columns: { id: true } } } },
        student: NAME_PARTS,
      },
    });

    /** Each person once, however many classes they have it in. */
    const listHolders = (role: string) => {
      const rows = held.filter((row) => row.role === role);
      const jobs = nameJobs(rows, school);

      return [...Map.groupBy(rows, ({ personId }) => personId)].map(([personId, own]) => {
        const { person } = foundRow(own[0]);
        const ends = own.flatMap(({ endsAt }) => endsAt?.getTime() ?? []);
        const endsAt = ends.length === own.length ? new Date(Math.max(...ends)) : null;

        return {
          hasLogin: person.logins.length > 0,
          jobs: jobs.get(personId) ?? [],
          lastDay: endsAt && toLastDay({ endsAt, timeZone: school.timeZone }),
          name: getFullName(person),
          personId,
          students: own.flatMap(({ student }) => (student ? [getFullName(student)] : [])),
        };
      });
    };

    return {
      canChange: may("change", "roles"),
      own: getOwnAccess(may),
      roles: listSchoolRoles(school).map((shape) => ({
        ...shape,
        isChanged: shape.role in school.settings.roles,
        isOurs: isReadyRole({ kind: school.kind, role: shape.role }),
        people: listHolders(shape.role),
      })),
    };
  },
  target: ({ schoolId }) => ({ school: schoolId }),
});

async function writeRoles({
  after,
  db,
  may,
  now,
  role,
  school,
}: {
  after: SchoolSettings["roles"];
  db: SchoolsDb;
  may: May;
  now: Date;
  role: string;
  school: RoleSchool & { id: string };
}): Promise<{ after: RoleAccess; before: RoleAccess }> {
  const changed: RoleSchool = { kind: school.kind, settings: { ...school.settings, roles: after } };
  const before = getSchoolRole({ role, school }).access;
  const next = getSchoolRole({ role, school: changed }).access;

  mustNotGiveMore({ after: next, before, may, role });

  foundRow(
    await db
      .update(tables.schools)
      .set({ settings: changed.settings })
      .where(eq(tables.schools.id, school.id))
      .returning({ id: tables.schools.id }),
  );

  await mustKeepSomeone({ db, now, school: changed });

  return { after: next, before };
}

/** Changes what a role sees, or makes one of the school's own. */
export const saveRole = defineSchoolChange({
  alsoChanges: ["settings"],
  area: "roles",
  input: z.strictObject({
    access: roleAccessSchema,
    /** Only for a role the school makes. A ready-made one keeps the name everyone knows. */
    own: z
      .strictObject({ name: z.string().trim().min(1).max(MAX_NAME), reach: z.enum(ROLE_REACHES) })
      .nullable(),
    /** Null makes a new one. */
    role: z.string().nullable(),
    schoolId: uuidSchema(),
  }),
  name: "saveRole",
  output: z.object({ role: z.string() }),
  run: async ({ db, mayUntil, now, school }, { access, own, role: asked }) => {
    const held = await holdRoles({ db, school });
    const { roles } = held.settings;
    const role = asked ?? `own-${randomUUID()}`;
    const isReady = isReadyRole({ kind: school.kind, role });
    const isKnown = isReady || role in roles;

    if ((asked !== null && !isKnown) || isReady === (own !== null)) {
      return refuse("notFound");
    }

    if (Object.keys(roles).length >= MOST_ROLES && !(role in roles)) {
      return refuse("tooMany");
    }

    const isTaken = Object.entries(roles).some(
      ([key, { name }]) => key !== role && name?.toLowerCase() === own?.name.toLowerCase(),
    );

    if (own && isTaken) {
      return refuse("nameTaken");
    }

    // How far a role reaches is on each person who has it, so it's settled while nobody does.
    const reach = roles[role]?.reach ?? own?.reach;

    const changed = await writeRoles({
      after: { ...roles, [role]: own ? { access, name: own.name, reach } : { access } },
      db,
      // What a role sees is for good, whoever says it.
      may: mayUntil(null),
      now,
      role,
      school: { ...held, id: school.id },
    });

    const name = own?.name ?? role;

    return {
      after: { ...changed.after, name },
      before: asked === null ? null : { ...changed.before, name: roles[role]?.name ?? role },
      output: { role },
    };
  },
  target: ({ schoolId }) => ({ school: schoolId }),
});

/** Takes the school's own word on a role away: a ready-made one is as it came, and its own is gone. */
export const dropRole = defineSchoolChange({
  alsoChanges: ["settings"],
  area: "roles",
  input: z.strictObject({ role: z.string(), schoolId: uuidSchema() }),
  name: "dropRole",
  output: z.object({}),
  run: async ({ db, mayUntil, now, school }, { role }) => {
    const held = await holdRoles({ db, school });
    const { [role]: dropped, ...rest } = held.settings.roles;

    if (!dropped) {
      return refuse("notFound");
    }

    const isInUse =
      !isReadyRole({ kind: school.kind, role }) &&
      (await db.$count(tables.schoolRoles, matching.schoolRoles({ ...liveRole(now), role }))) > 0;

    if (isInUse) {
      return refuse("inUse");
    }

    const changed = await writeRoles({
      after: rest,
      db,
      may: mayUntil(null),
      now,
      role,
      school: { ...held, id: school.id },
    });

    const name = dropped.name ?? role;
    return { after: { ...changed.after, name }, before: { ...changed.before, name }, output: {} };
  },
  target: ({ schoolId }) => ({ school: schoolId }),
});
