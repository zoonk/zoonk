import "server-only";
import { db } from "@zoonk/db";
import { toLearnerBlueprint } from "../../library/exams/words/learner-exam";

/** The exam a page is for, read in the page's language; null for every other course. */
export async function loadCourseExam(courseId: string) {
  const course = await db.query.courses.findFirst({
    columns: { language: true },
    where: { examBlueprint: { ownerId: { isNull: true }, visibility: "public" }, id: courseId },
    with: { examBlueprint: true },
  });

  return course?.examBlueprint
    ? toLearnerBlueprint({ blueprint: course.examBlueprint, language: course.language })
    : null;
}

export type CourseExam = NonNullable<Awaited<ReturnType<typeof loadCourseExam>>>;
