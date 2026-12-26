import "server-only";
import { randomUUID } from "node:crypto";
import { type Filter, eq, foundRow, jsonAt, matching, tables } from "@zoonk/db";
import { refuse } from "../access/define-school-capability";
import { type SchoolsDb } from "../access/in-schools";
import { type SubjectGrades, getSubjectCourse, subjectGradesSchema } from "../classes/class-shape";
import { finishSchoolWork, oweSchoolWork } from "../due/school-due";
import { type GivenCourse, toGivenSubject } from "./given-course";

type GradeEntry = SubjectGrades[number];

/** The same grades with one of them changed. It keeps its curriculum, whatever course it has. */
function changeGrade({
  given,
  grade,
  grades,
}: {
  given: Pick<GradeEntry, "course" | "gift" | "wantsCourse">;
  grade: string;
  grades: SubjectGrades;
}): SubjectGrades {
  const curriculum = grades.find((one) => one.grade === grade)?.curriculum;
  const others = grades.filter((one) => one.grade !== grade);
  return [...others, { ...given, ...(curriculum && { curriculum }), grade }];
}

/** Gives it to the classes that don't have it. Each remembers what it had and which press this was. */
export async function giveToClasses({
  classIds,
  db,
  given,
  now,
}: {
  classIds: string[];
  db: SchoolsDb;
  given: GivenCourse;
  now: Date;
}): Promise<{ changed: number; giftId: string }> {
  const subjectKey = toGivenSubject(given);
  const giftId = randomUUID();

  if (classIds.length === 0) {
    return { changed: 0, giftId };
  }

  const made = await db
    .insert(tables.classSubjects)
    .values(classIds.map((classId) => ({ classId, subjectKey })))
    .onConflictDoNothing()
    .returning({ id: tables.classSubjects.id });

  const isNew = new Set(made.map(({ id }) => id));

  const subjects = await db.query.classSubjects.findMany({
    columns: { grades: true, id: true },
    where: { classId: { in: classIds }, subjectKey },
  });

  const changes = subjects.flatMap(({ grades: stored, id }) => {
    const grades = subjectGradesSchema.parse(stored);
    const { course, wantsCourse } = grades.find((one) => one.grade === given.grade) ?? {};
    const hasIt = given.courseId ? course === given.courseId : Boolean(wantsCourse);

    const gift = {
      id: giftId,
      isNewSubject: isNew.has(id),
      was: { ...(course && { course }), ...(wantsCourse && { wantsCourse }) },
    };

    const next = given.courseId ? { course: given.courseId } : { wantsCourse: true as const };

    return hasIt
      ? []
      : [{ grades: changeGrade({ given: { ...next, gift }, grade: given.grade, grades }), id }];
  });

  // One transaction has one connection, so these take turns.
  for (const { grades, id } of changes) {
    // oxlint-disable-next-line no-await-in-loop -- See above.
    await saveGrades({ db, grades, id, now });
  }

  return { changed: changes.length, giftId };
}

/** One row is owed for the whole subject, for as long as any of its grades waits for its course. */
async function saveGrades({
  db,
  grades,
  id,
  now,
}: {
  db: SchoolsDb;
  grades: SubjectGrades;
  id: string;
  now: Date;
}): Promise<void> {
  foundRow(
    await db
      .update(tables.classSubjects)
      .set({ grades })
      .where(eq(tables.classSubjects.id, id))
      .returning({ id: tables.classSubjects.id }),
  );

  const work = { kind: "writeCourse", rowId: id } as const;

  await (grades.some(({ wantsCourse }) => wantsCourse)
    ? oweSchoolWork(db, { ...work, dueAt: now })
    : finishSchoolWork(db, work));
}

type Gifted = { grade: string; grades: SubjectGrades; id: string; subjectKey: string };

/** What still is as that press left it. Whoever changed one since made it theirs. */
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
      RAW: (row) => jsonAt(row.grades).contains([{ gift: { id: giftId } }]),
      schoolClass: { year: { state: { ne: "closed" } } },
    },
  });

  return rows.flatMap(({ grades: stored, id, subjectKey }) => {
    const grades = subjectGradesSchema.parse(stored);
    const entry = grades.find(({ gift }) => gift?.id === giftId);
    return entry ? [{ grade: entry.grade, grades, id, subjectKey }] : [];
  });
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

/** Gives each of them back what it had before that press. A subject it made goes, unless somebody used it. */
export async function takeBack({
  db,
  gifted,
  now,
}: {
  db: SchoolsDb;
  gifted: readonly Gifted[];
  now: Date;
}): Promise<void> {
  for (const { grade, grades: before, id, subjectKey } of gifted) {
    const { isNewSubject = false, was = {} } =
      before.find((one) => one.grade === grade)?.gift ?? {};

    const grades = changeGrade({ given: was, grade, grades: before });
    // oxlint-disable-next-line no-await-in-loop -- One transaction has one connection.
    const used = await db.$count(tables.classSubjects, matching.classSubjects({ ...HAS_USE, id }));
    const isUsed = used > 0;
    const isOwnCourse = getSubjectCourse(subjectKey) !== null;

    // A course that's a subject by itself is nothing without it, and what a class did in it stays.
    if (isOwnCourse && isUsed) {
      refuse("inUse");
    }

    // oxlint-disable-next-line no-await-in-loop -- See above.
    await saveGrades({ db, grades, id, now });

    if (
      isNewSubject &&
      !isUsed &&
      !grades.some(({ course, wantsCourse }) => course ?? wantsCourse)
    ) {
      foundRow(
        // oxlint-disable-next-line no-await-in-loop -- See above.
        await db
          .delete(tables.classSubjects)
          .where(eq(tables.classSubjects.id, id))
          .returning({ id: tables.classSubjects.id }),
      );
    }
  }
}
