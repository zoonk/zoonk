import "server-only";
import { eq, foundRow, sql, tables } from "@zoonk/db";
import { findPlacedCourse } from "../../library/official-units/place-course";
import { type SchoolsDb } from "../access/in-schools";
import { readSharedLibrary } from "../access/shared-library";
import { type SubjectGrades, subjectGradesSchema } from "../classes/class-shape";
import { type AskedTrack } from "./read-asked";

/** The course a grade asked for, once somebody wrote its first lessons. */
export type PlacedCourse = { courseId: string | null; gradeKey: string };

export async function findPlacedCourses(tracks: readonly AskedTrack[]): Promise<PlacedCourse[]> {
  const asked = tracks.filter(({ wantsCourse }) => wantsCourse);

  if (asked.length === 0) {
    return [];
  }

  const frameworks = await readSharedLibrary((db) =>
    db.query.curriculumFrameworks.findMany({
      columns: { id: true, publisherId: true },
      where: { publisherId: { in: asked.map(({ curriculum }) => curriculum) } },
    }),
  );

  const idOf = new Map(frameworks.map(({ id, publisherId }) => [publisherId, id]));

  return Promise.all(
    asked.map(async ({ curriculum, gradeKey, language, stage, subjectKey }) => {
      const curriculumId = idOf.get(curriculum);

      return {
        courseId: curriculumId
          ? await findPlacedCourse({ curriculumId, gradeKey, language, stage, subjectKey })
          : null,
        gradeKey,
      };
    }),
  );
}

/** Gives a class the courses it asked for. False while one of them has no lesson yet. */
export async function placeCourses({
  classSubjectId,
  courses,
  db,
}: {
  classSubjectId: string;
  courses: readonly PlacedCourse[];
  db: SchoolsDb;
}): Promise<boolean> {
  const ready = new Map(
    courses.flatMap(({ courseId, gradeKey }) => (courseId ? [[gradeKey, courseId] as const] : [])),
  );

  if (ready.size > 0) {
    await db.execute(
      sql`SELECT id FROM class_subjects WHERE id = ${classSubjectId}::uuid FOR UPDATE`,
    );

    const subject = await db.query.classSubjects.findFirst({ where: { id: classSubjectId } });

    if (subject) {
      const grades: SubjectGrades = subjectGradesSchema
        .parse(subject.grades)
        .map(({ wantsCourse, ...grade }) => {
          const course = ready.get(grade.grade);

          if (wantsCourse && course) {
            return { ...grade, course };
          }

          return wantsCourse ? { ...grade, wantsCourse } : grade;
        });

      foundRow(
        await db
          .update(tables.classSubjects)
          .set({ grades })
          .where(eq(tables.classSubjects.id, classSubjectId))
          .returning({ id: tables.classSubjects.id }),
      );
    }
  }

  return ready.size === courses.length;
}
