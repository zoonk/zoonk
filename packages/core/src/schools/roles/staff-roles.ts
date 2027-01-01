import { type Filter, eq, foundRow, matching, tables } from "@zoonk/db";
import { getIsoDay } from "@zoonk/utils/calendar-day";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { refuseClosedClasses } from "../access/closed-year";
import { defineSchoolChange, refuse } from "../access/define-school-capability";
import { type SchoolsDb } from "../access/in-schools";
import { getSchoolDay } from "../access/school-day";
import { type SchoolFacts } from "../access/school-facts";
import { NAME_PARTS, getFullName } from "../day/shown-name";
import { startTellingHelpers } from "../due/start-due-work";
import { stopKeys } from "../keys/live-keys";
import { toSchoolSearch } from "../official-schools/official-school";
import { inClassFrom } from "../people/enroll";
import { moveAsks } from "../safety/open-asks";
import { type JobPlace, findPlaces, jobPlacesSchema } from "./job-places";
import { type RoleReach, TOWN_ROLE, getSchoolRole, listSchoolRoles } from "./role-list";
import {
  type May,
  holdRoles,
  liveRole,
  mustKeepSomeone,
  mustNotGiveMore,
  toRoleEnd,
} from "./role-rules";

const MAX_NAME = 120;

type GivenFor = { places: readonly JobPlace[]; studentId: string | null };

/** A role goes to classes and subjects, a student or the school, as it says, and to ones that are really there. */
async function findReaches({
  db,
  givenFor: { places, studentId },
  reach,
}: {
  db: SchoolsDb;
  givenFor: GivenFor;
  reach: RoleReach;
}) {
  if (reach === "school") {
    return [{ reach: "school" as const }];
  }

  if (reach === "classes") {
    return findPlaces({ db, places });
  }

  const child =
    studentId &&
    (await db.$count(tables.enrollments, eq(tables.enrollments.personId, studentId))) > 0;

  return child ? [{ reach: "student" as const, studentId }] : refuse("noStudent");
}

const giveRoleInput = z.strictObject({
  /** The last day they have it. It ends by itself after it. */
  endsOn: z.iso.date().nullable().default(null),
  /** The classes and subjects it's for, when it's for some. */
  places: jobPlacesSchema.default([]),
  role: z.string(),
  schoolId: uuidSchema(),
  studentId: uuidSchema().nullable().default(null),
  who: z.union([
    z.strictObject({ personId: uuidSchema() }),
    z.strictObject({
      familyName: z.string().trim().max(MAX_NAME),
      givenName: z.string().trim().min(1).max(MAX_NAME),
    }),
  ]),
});

type Given = {
  db: SchoolsDb;
  mayUntil: (until: Date | null) => May;
  now: Date;
  school: SchoolFacts;
};

/** For a change that gives a role as part of something else, with everything that keeps one from being given. */
export async function giveRoleTo(
  { db, mayUntil, now, school }: Given,
  { endsOn, places, role, studentId, who }: z.output<typeof giveRoleInput>,
) {
  if (endsOn && endsOn < getIsoDay({ now, timeZone: school.timeZone })) {
    return refuse("pastDay");
  }

  await refuseClosedClasses({ classIds: places.map(({ classId }) => classId), db });

  const held = await holdRoles({ db, school });
  const shape = listSchoolRoles(held).find((known) => known.role === role);

  if (!shape) {
    return refuse("notFound");
  }

  if (role === TOWN_ROLE) {
    return refuse("notYours");
  }

  const endsAt = endsOn ? toRoleEnd({ endsOn, timeZone: school.timeZone }) : null;
  const may = mayUntil(endsAt);

  // A stand-in gives nothing past their own last day, to themselves least of all.
  if (!may("change", "roles")) {
    return refuse("notYours");
  }

  mustNotGiveMore({ after: shape.access, may, role });

  const givenFor = { places, studentId };
  const reaches = await findReaches({ db, givenFor, reach: shape.reach });

  const person =
    "personId" in who
      ? await db.query.schoolPeople.findFirst({ where: { id: who.personId } })
      : foundRow(
          await db
            .insert(tables.schoolPeople)
            .values({
              familyName: who.familyName || null,
              givenName: who.givenName,
              searchName: toSchoolSearch(who.givenName, who.familyName),
            })
            .returning(),
        );

  // A child here is a student, whatever anyone calls them.
  const isStudent =
    person &&
    (await db.$count(
      tables.enrollments,
      matching.enrollments({
        ...inClassFrom(getSchoolDay({ now, timeZone: school.timeZone })),
        personId: person.id,
      }),
    )) > 0;

  if (!person || person.mergedIntoId || isStudent) {
    return refuse(isStudent ? "isStudent" : "notFound");
  }

  const given = [];

  for (const reach of reaches) {
    const row = { personId: person.id, role, ...reach } satisfies Filter<"schoolRoles">;

    // Given again, it's the same role with the last day said now, or with none.
    // oxlint-disable-next-line no-await-in-loop -- One transaction has one connection.
    const had = await db.query.schoolRoles.findFirst({ where: { ...row, ...liveRole(now) } });

    given.push(
      foundRow(
        had
          ? // oxlint-disable-next-line no-await-in-loop -- The same.
            await db
              .update(tables.schoolRoles)
              .set({ endsAt })
              .where(eq(tables.schoolRoles.id, had.id))
              .returning()
          : // oxlint-disable-next-line no-await-in-loop -- The same.
            await db
              .insert(tables.schoolRoles)
              .values({ ...row, endsAt, startsAt: now })
              .returning(),
      ),
    );
  }

  if (endsAt) {
    await mustKeepSomeone({ db, now, school: held });
  }

  return {
    after: { lastDay: endsOn, person: getFullName(person), role: shape.name ?? role },
    before: { lastDay: null, person: null, role: null },
    output: { personId: person.id, roleIds: given.map(({ id }) => id) },
  };
}

/** Gives one of the staff a role, or someone new to the school with it. */
export const giveRole = defineSchoolChange({
  alsoChanges: ["people"],
  area: "roles",
  input: giveRoleInput,
  name: "giveRole",
  output: z.object({ personId: z.string(), roleIds: z.array(z.string()) }),
  run: (given, asked) => giveRoleTo(given, asked),
  target: ({ schoolId }) => ({ school: schoolId }),
});

/** Ends one role now. Whoever had only this one is out with their next tap. */
export const endRole = defineSchoolChange({
  alsoChanges: ["people"],
  area: "roles",
  input: z.strictObject({ roleId: uuidSchema(), schoolId: uuidSchema() }),
  name: "endRole",
  output: z.object({}),
  run: async ({ db, now, school }, { roleId }) => {
    const held = await holdRoles({ db, school });

    const role = await db.query.schoolRoles.findFirst({
      where: { ...liveRole(now), id: roleId },
      with: { person: NAME_PARTS },
    });

    if (!role) {
      return refuse("notFound");
    }

    foundRow(
      await db
        .update(tables.schoolRoles)
        .set({ endsAt: now })
        .where(eq(tables.schoolRoles.id, roleId))
        .returning({ id: tables.schoolRoles.id }),
    );

    await mustKeepSomeone({ db, now, school: held });
    await moveAsks({ db, now });

    const name = getSchoolRole({ role: role.role, school: held }).name ?? role.role;

    return {
      after: { person: getFullName(role.person), role: null },
      before: { person: getFullName(role.person), role: name },
      output: {},
    };
  },
  starts: () => startTellingHelpers(),
  target: ({ schoolId }) => ({ school: schoolId }),
});

/** Ends all that one of the staff does here. What they did stays theirs in the record, and their code opens nothing. */
export const leaveStaff = defineSchoolChange({
  alsoChanges: ["classes", "people"],
  area: "roles",
  input: z.strictObject({ personId: uuidSchema(), schoolId: uuidSchema() }),
  name: "leaveStaff",
  output: z.object({}),
  run: async ({ db, now, school }, { personId }) => {
    const held = await holdRoles({ db, school });

    const roles = await db.query.schoolRoles.findMany({
      where: { ...liveRole(now), personId },
      with: { person: NAME_PARTS },
    });

    const [first] = roles;

    if (!first) {
      return refuse("notFound");
    }

    await db
      .update(tables.schoolRoles)
      .set({ endsAt: now })
      .where(matching.schoolRoles({ id: { in: roles.map(({ id }) => id) } }));

    await mustKeepSomeone({ db, now, school: held });
    await moveAsks({ db, now });
    await stopKeys({ db, kind: "invitation", now, owner: { personId } });

    const person = getFullName(first.person);
    const names = roles.map(({ role }) => getSchoolRole({ role, school: held }).name ?? role);

    return {
      after: { person, role: null },
      before: { person, role: [...new Set(names)].join(", ") },
      output: {},
    };
  },
  starts: () => startTellingHelpers(),
  target: ({ schoolId }) => ({ school: schoolId }),
});
