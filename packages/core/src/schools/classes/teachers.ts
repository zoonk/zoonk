import "server-only";
import { asc, desc, matching, sql, tables } from "@zoonk/db";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import {
  type SchoolActor,
  defineSchoolChange,
  defineSchoolRead,
  refuse,
} from "../access/define-school-capability";
import { type SchoolsDb } from "../access/in-schools";
import { getRoleAccess } from "../access/roles";
import { type SchoolFacts } from "../access/school-facts";
import { liveRole } from "../roles/role-rules";

export const teacherSchema = z.object({
  familyName: z.string().nullable(),
  givenName: z.string(),
  id: z.string(),
});

const TEACHER = "teacher";

/** Whoever has it for good comes before one with a last day, and the first is the one a class's page changes. */
export function orderTeachers(row: typeof tables.schoolRoles) {
  return [desc(row.endsAt), desc(row.startsAt), asc(row.id)];
}
const NAMES = { columns: { familyName: true, givenName: true, id: true } } as const;

/** Everyone who works here, to pick a class's teacher from. */
export const listTeachers = defineSchoolRead({
  area: "classes",
  input: z.strictObject({ schoolId: uuidSchema() }),
  name: "listTeachers",
  output: z.object({ teachers: z.array(teacherSchema) }),
  run: async ({ db, now }) => ({
    teachers: await db.query.schoolPeople.findMany({
      ...NAMES,
      orderBy: (row) => [asc(row.givenName), asc(row.familyName)],
      where: { mergedIntoId: { isNull: true }, roles: liveRole(now) },
    }),
  }),
  target: ({ schoolId }) => ({ school: schoolId }),
});

type Given = { actor: SchoolActor; db: SchoolsDb; school: SchoolFacts };

/** By the role they keep classes with. Another of theirs may be for one subject, and this may be a whole class. */
function mayMark({ actor, school }: Pick<Given, "actor" | "school">): boolean {
  return (
    actor.isLasting &&
    getRoleAccess({ role: actor.role, roles: school.settings.roles }).marks === "change"
  );
}

type Place =
  | { classId: string; reach: "schoolClass" }
  | { classSubjectId: string; reach: "classSubject" };

/**
 * Hands a class or a subject to someone who already works here, in place of the first teacher its page names: whoever
 * teaches it with them stays. That one's role ends now and its row stays, so what they did there is still theirs in the
 * record. Two people who pick at once wait for each
 * other, and the second one's pick replaces the first's.
 */
async function handOver({
  actor,
  classId,
  db,
  personId,
  place,
  school,
}: Given & { classId: string; personId: string | null; place: Place }) {
  await db.execute(sql`SELECT 1 FROM school_classes WHERE id = ${classId}::uuid FOR UPDATE`);
  // Whoever we waited for began after this change did.
  const now = new Date();

  // Whoever keeps the classes gives them to others. Marking one's own takes someone who may mark for good.
  if (personId === actor.personId && !mayMark({ actor, school })) {
    return refuse("notYourself");
  }

  if (personId) {
    const works = await db.query.schoolRoles.findFirst({
      columns: { id: true },
      where: { ...liveRole(now), personId },
    });

    if (!works) {
      return refuse("notFound");
    }
  }

  const before = await db.query.schoolRoles.findMany({
    columns: { endsAt: true, id: true, personId: true },
    orderBy: orderTeachers,
    where: { ...liveRole(now), ...place, role: TEACHER },
    with: { person: NAMES },
  });

  const leaving = before.slice(0, 1).filter((role) => role.personId !== personId);

  await db
    .update(tables.schoolRoles)
    .set({ endsAt: now })
    .where(matching.schoolRoles({ id: { in: leaving.map(({ id }) => id) } }));

  const theirs = before.find((role) => role.personId === personId);

  if (theirs) {
    // Until now with a last day, and from now on for good.
    await db
      .update(tables.schoolRoles)
      .set({ endsAt: null })
      .where(matching.schoolRoles({ endsAt: { isNotNull: true }, id: theirs.id }));
  } else if (personId) {
    await db
      .insert(tables.schoolRoles)
      .values({ ...place, personId, role: TEACHER, startsAt: now })
      .onConflictDoNothing();
  }

  return {
    after: { teacherId: personId },
    before: { teacherId: leaving[0]?.personId ?? before[0]?.personId ?? null },
    output: {},
  };
}

const personId = uuidSchema().nullable();

/** Who has the whole class: every subject that names nobody else. */
export const setClassTeacher = defineSchoolChange({
  alsoChanges: ["roles", "people"],
  area: "classes",
  input: z.strictObject({ classId: uuidSchema(), personId }),
  name: "setClassTeacher",
  output: z.object({}),
  run: ({ actor, db, school }, { classId, personId: next }) =>
    handOver({
      actor,
      classId,
      db,
      personId: next,
      place: { classId, reach: "schoolClass" },
      school,
    }),
  target: ({ classId }) => ({ wholeClass: classId }),
});

export const setSubjectTeacher = defineSchoolChange({
  alsoChanges: ["roles", "people"],
  area: "classes",
  input: z.strictObject({ classSubjectId: uuidSchema(), personId }),
  name: "setSubjectTeacher",
  output: z.object({}),
  run: ({ actor, db, school, target }, { classSubjectId, personId: next }) =>
    handOver({
      actor,
      classId: target.classId ?? "",
      db,
      personId: next,
      place: { classSubjectId, reach: "classSubject" },
      school,
    }),
  target: ({ classSubjectId }) => ({ classSubject: classSubjectId }),
});
