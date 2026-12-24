import "server-only";
import { prisma } from "@zoonk/db";

/** A class finds its grade's course by its curriculum, its grade and its subject. */
export async function placeCourse({
  courseId,
  ...place
}: {
  courseId: string;
  curriculumId: string;
  gradeKey: string;
  subjectKey: string;
}): Promise<void> {
  await prisma.course.update({ data: place, where: { id: courseId } });
}
