import "server-only";
import { matching, tables } from "@zoonk/db";
import { type TrainingCourse, loadCatalogCourse } from "../../courses/training-courses";
import { type SchoolsDb } from "../access/in-schools";
import { loadToPlay } from "../work/load-to-play";

type Asked = { courseId: string; lessonId: string; version: number };

/** Read before anyone was checked, so nothing of it leaves until `mayTakeLesson` says so. */
export async function loadLessonToTake({ courseId, lessonId, version }: Asked) {
  const [course, played] = await Promise.all([
    loadCatalogCourse(courseId),
    loadToPlay({ lessonId, version }),
  ]);

  return { course, played };
}

/**
 * Whether it's a lesson of a course our team offers, or of one they already began. Any other lesson may be a
 * child's, another school's or somebody's own.
 */
export async function mayTakeLesson({
  course,
  db,
  lessonId,
  personId,
}: {
  course: (TrainingCourse & { isOffered: boolean }) | null;
  db: SchoolsDb;
  lessonId: string;
  personId: string;
}): Promise<boolean> {
  if (!course?.lessons.some(({ id }) => id === lessonId)) {
    return false;
  }

  const begun = matching.trainingLessons({ courseId: course.id, personId });
  return course.isOffered || (await db.$count(tables.trainingLessons, begun)) > 0;
}
