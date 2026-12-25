import { type Filter, eq, foundRow, matching, tables } from "@zoonk/db";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { defineSchoolChange, refuse } from "../access/define-school-capability";
import { type SchoolsDb } from "../access/in-schools";
import { getSchoolDay } from "../access/school-day";
import { type SchoolFacts } from "../access/school-facts";
import { NAME_PARTS, toFullName } from "../keys/key-students";
import { toSchoolSearch } from "../official-schools/official-school";
import { inClassFrom } from "../people/enroll";
import { type RoleReach, TOWN_ROLE, getSchoolRole, listSchoolRoles } from "./role-list";
import { type May, holdRoles, liveRole, mustKeepSomeone, mustNotGiveMore } from "./role-rules";

const MAX_NAME = 120;

type GivenFor = { classId: string | null; studentId: string | null };

/** A role goes to a class, a student or the school, as it says, and to one that's really there. */
async function findReach({
  db,
  givenFor: { classId, studentId },
  reach,
}: {
  db: SchoolsDb;
  givenFor: GivenFor;
  reach: RoleReach;
}) {
  if (reach === "school") {
    return { reach: "school" as const };
  }

  if (reach === "classes") {
    const found = classId && (await db.query.schoolClasses.findFirst({ where: { id: classId } }));
    return found ? { classId: found.id, reach: "schoolClass" as const } : refuse("noClass");
  }

  const child =
    studentId &&
    (await db.$count(tables.enrollments, eq(tables.enrollments.personId, studentId))) > 0;

  return child ? { reach: "student" as const, studentId } : refuse("noStudent");
}

const giveRoleInput = z.strictObject({
  classId: uuidSchema().nullable(),
  role: z.string(),
  schoolId: uuidSchema(),
  studentId: uuidSchema().nullable(),
  who: z.union([
    z.strictObject({ personId: uuidSchema() }),
    z.strictObject({
      familyName: z.string().trim().max(MAX_NAME),
      givenName: z.string().trim().min(1).max(MAX_NAME),
    }),
  ]),
});

type Given = { db: SchoolsDb; may: May; now: Date; school: SchoolFacts };

/** For a change that gives a role as part of something else, with everything that keeps one from being given. */
export async function giveRoleTo(
  { db, may, now, school }: Given,
  { classId, role, studentId, who }: z.output<typeof giveRoleInput>,
) {
  const held = await holdRoles({ db, school });
  const shape = listSchoolRoles(held).find((known) => known.role === role);

  if (!shape) {
    return refuse("notFound");
  }

  if (role === TOWN_ROLE) {
    return refuse("notYours");
  }

  mustNotGiveMore({ after: shape.access, may, role });

  const reach = await findReach({ db, givenFor: { classId, studentId }, reach: shape.reach });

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

  const row = { personId: person.id, role, ...reach } satisfies Filter<"schoolRoles">;

  await db
    .insert(tables.schoolRoles)
    .values({ ...row, startsAt: now })
    .onConflictDoNothing();

  const given = foundRow(
    await db.query.schoolRoles.findFirst({ where: { ...row, endsAt: { isNull: true } } }),
  );

  return {
    after: { person: toFullName(person), role: shape.name ?? role },
    before: { person: null, role: null },
    output: { personId: person.id, roleId: given.id },
  };
}

/** Gives one of the staff a role, or someone new to the school with it. */
export const giveRole = defineSchoolChange({
  alsoChanges: ["people"],
  area: "roles",
  input: giveRoleInput,
  name: "giveRole",
  output: z.object({ personId: z.string(), roleId: z.string() }),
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

    const name = getSchoolRole({ role: role.role, school: held }).name ?? role.role;

    return {
      after: { person: toFullName(role.person), role: null },
      before: { person: toFullName(role.person), role: name },
      output: {},
    };
  },
  target: ({ schoolId }) => ({ school: schoolId }),
});
