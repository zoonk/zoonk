import "server-only";
import { randomUUID } from "node:crypto";
import { type Filter, eq, foundRow, jsonAt, matching, tables } from "@zoonk/db";
import { refuse } from "../access/define-school-capability";
import { type SchoolsDb } from "../access/in-schools";
import { type SubjectGrades, subjectGradesSchema, toCourseSubject } from "../classes/class-shape";
import { type GivenCourse } from "./given-course";

async function saveGrades({
  db,
  grades,
  id,
}: {
  db: SchoolsDb;
  grades: SubjectGrades;
  id: string;
}): Promise<void> {
  foundRow(
    await db
      .update(tables.classSubjects)
      .set({ grades })
      .where(eq(tables.classSubjects.id, id))
      .returning({ id: tables.classSubjects.id }),
  );
}

/** Gives it to the classes that don't have it, as a subject of its own. Each remembers which press this was. */
export async function giveToClasses({
  classIds,
  db,
  given: { courseId, grade },
}: {
  classIds: string[];
  db: SchoolsDb;
  given: GivenCourse;
}): Promise<{ changed: number; giftId: string }> {
  const subjectKey = toCourseSubject(courseId);
  const giftId = randomUUID();

  if (classIds.length === 0) {
    return { changed: 0, giftId };
  }

  await db
    .insert(tables.classSubjects)
    .values(classIds.map((classId) => ({ classId, subjectKey })))
    .onConflictDoNothing();

  const subjects = await db.query.classSubjects.findMany({
    columns: { grades: true, id: true },
    where: { classId: { in: classIds }, subjectKey },
  });

  const without = subjects
    .map(({ grades, id }) => ({ grades: subjectGradesSchema.parse(grades), id }))
    .filter(({ grades }) => !grades.some((one) => one.grade === grade));

  // One transaction has one connection, so these take turns.
  for (const { grades, id } of without) {
    const next = [...grades, { course: courseId, gift: giftId, grade }];
    // oxlint-disable-next-line no-await-in-loop -- See above.
    await saveGrades({ db, grades: next, id });
  }

  return { changed: without.length, giftId };
}

type Gifted = { grades: SubjectGrades; id: string; subjectKey: string };

/** The classes that still have what that press gave. */
export async function findGifted({
  classId,
  db,
  giftId,
}: {
  classId?: string;
  db: SchoolsDb;
  giftId: string;
}): Promise<Gifted[]> {
  const rows = await db.query.classSubjects.findMany({
    columns: { grades: true, id: true, subjectKey: true },
    where: {
      ...(classId && { classId }),
      RAW: (row) => jsonAt(row.grades).contains([{ gift: giftId }]),
      schoolClass: { year: { state: { ne: "closed" } } },
    },
  });

  return rows.map((row) => ({ ...row, grades: subjectGradesSchema.parse(row.grades) }));
}

const HAS_USE = {
  OR: [
    { assignments: true },
    { columns: true },
    { results: true },
    { rolls: true },
    { sessions: true },
  ],
} satisfies Filter<"classSubjects">;

/** Takes one press back. The subject goes with its last grade, and what a class did in it keeps it there. */
export async function takeBack({
  db,
  gifted,
  giftId,
}: {
  db: SchoolsDb;
  gifted: readonly Gifted[];
  giftId: string;
}): Promise<void> {
  for (const { grades, id } of gifted) {
    // oxlint-disable-next-line no-await-in-loop -- One transaction has one connection.
    const used = await db.$count(tables.classSubjects, matching.classSubjects({ ...HAS_USE, id }));

    if (used > 0) {
      refuse("inUse");
    }

    const left = grades.filter(({ gift }) => gift !== giftId);

    // oxlint-disable-next-line no-await-in-loop -- See above.
    await (left.length > 0
      ? saveGrades({ db, grades: left, id })
      : db
          .delete(tables.classSubjects)
          .where(eq(tables.classSubjects.id, id))
          .returning({ id: tables.classSubjects.id })
          .then(foundRow));
  }
}
