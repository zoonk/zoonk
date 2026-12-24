import "server-only";
import { type ContentStage, prisma } from "@zoonk/db";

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

/** The course of a curriculum's grade and subject, for one age and language. Null while nobody wrote a lesson. */
export async function findPlacedCourse(place: {
  curriculumId: string;
  gradeKey: string;
  language: string;
  stage: ContentStage | null;
  subjectKey: string;
}): Promise<string | null> {
  const course = await prisma.course.findFirst({
    orderBy: { createdAt: "asc" },
    select: { id: true },
    where: { ...place, userId: null },
  });

  return course?.id ?? null;
}
