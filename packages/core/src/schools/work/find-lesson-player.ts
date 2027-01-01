import "server-only";
import { foundRow } from "@zoonk/db";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { readLanguagePlace } from "../language/student-place";
import { findClassCourse } from "./class-course";
import { type loadToPlay } from "./load-to-play";
import { isOldEnough } from "./old-enough";
import { type SelfInClass, findSelfInClass } from "./student-in-class";

export const lessonAtVersion = { lessonId: uuidSchema(), version: z.int().positive() };
export const lessonInAssignment = z.strictObject({
  assignmentId: uuidSchema(),
  ...lessonAtVersion,
});

/** Whoever is asking and the lesson they were given. Null when it's another lesson, or not for them. */
export async function findLessonPlayer(
  given: SelfInClass & { loaded: Awaited<ReturnType<typeof loadToPlay>> },
  { assignmentId, lessonId, version }: z.output<typeof lessonInAssignment>,
) {
  const { db, loaded } = given;
  const found = await findSelfInClass(given);

  const assignment = foundRow(
    await db.query.assignments.findFirst({ where: { id: assignmentId } }),
  );

  const isThis = assignment.lessonId === lessonId && assignment.lessonVersion === version;

  if (!loaded || !found || !isThis || found.age === null) {
    return null;
  }

  if (loaded.path) {
    const followed = await findClassCourse({
      classSubjectId: assignment.classSubjectId,
      db,
      gradeKey: found.student.gradeKey,
      rules: found.rules,
    });

    if (followed.courseId !== loaded.path.courseId) {
      return null;
    }

    const { open } = await readLanguagePlace({
      db,
      path: loaded.path,
      personId: given.actor.personId,
    });

    if (!open.some((lesson) => lesson.id === lessonId)) {
      return null;
    }
  }

  return isOldEnough({ age: found.age, stage: loaded.stage })
    ? { assignment, found, loaded }
    : null;
}
