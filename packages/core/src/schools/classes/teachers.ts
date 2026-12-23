import "server-only";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { defineSchoolChange, defineSchoolRead, refuse } from "../access/define-school-capability";
import { type SchoolsDb } from "../access/in-schools";

export const teacherSchema = z.object({
  familyName: z.string().nullable(),
  givenName: z.string(),
  id: z.string(),
});

const TEACHER = "teacher";
const NAMES = { familyName: true, givenName: true, id: true } as const;

/** A role that counts on a day, for whoever reads who teaches what. */
export function openRole(now: Date) {
  return { OR: [{ endsAt: null }, { endsAt: { gt: now } }], startsAt: { lte: now } };
}

/** Everyone who works here, to pick a class's teacher from. */
export const listTeachers = defineSchoolRead({
  area: "classes",
  input: z.strictObject({ schoolId: uuidSchema() }),
  name: "listTeachers",
  output: z.object({ teachers: z.array(teacherSchema) }),
  run: async ({ db, now }) => ({
    teachers: await db.schoolPerson.findMany({
      orderBy: [{ givenName: "asc" }, { familyName: "asc" }],
      select: NAMES,
      where: { mergedIntoId: null, roles: { some: openRole(now) } },
    }),
  }),
  target: ({ schoolId }) => ({ school: schoolId }),
});

type Place =
  | { classId: string; reach: "schoolClass" }
  | { classSubjectId: string; reach: "classSubject" };

/**
 * Hands a class or a subject to someone who already works here. The last teacher's role ends now and its row
 * stays, so what they did there is still theirs in the record.
 */
async function handOver({
  db,
  now,
  personId,
  place,
}: {
  db: SchoolsDb;
  now: Date;
  personId: string | null;
  place: Place;
}) {
  if (personId) {
    const works = await db.schoolRole.findFirst({
      select: { id: true },
      where: { ...openRole(now), personId },
    });

    if (!works) {
      return refuse("notFound");
    }
  }

  const before = await db.schoolRole.findMany({
    select: { id: true, person: { select: NAMES }, personId: true },
    where: { ...openRole(now), ...place, role: TEACHER },
  });

  const leaving = before.filter((role) => role.personId !== personId);

  await db.schoolRole.updateMany({
    data: { endsAt: now },
    where: { id: { in: leaving.map(({ id }) => id) } },
  });

  if (personId) {
    await db.schoolRole.createMany({
      data: { ...place, personId, role: TEACHER, startsAt: now },
      skipDuplicates: true,
    });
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
  run: ({ db, now }, { classId, personId: next }) =>
    handOver({ db, now, personId: next, place: { classId, reach: "schoolClass" } }),
  target: ({ classId }) => ({ class: classId }),
});

export const setSubjectTeacher = defineSchoolChange({
  alsoChanges: ["roles", "people"],
  area: "classes",
  input: z.strictObject({ classSubjectId: uuidSchema(), personId }),
  name: "setSubjectTeacher",
  output: z.object({}),
  run: ({ db, now }, { classSubjectId, personId: next }) =>
    handOver({ db, now, personId: next, place: { classSubjectId, reach: "classSubject" } }),
  target: ({ classSubjectId }) => ({ classSubject: classSubjectId }),
});
