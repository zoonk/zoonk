import { type CompanyCourse, type CourseLesson } from "./company-course";

// Apart from the contract, so a page that lists courses doesn't load its schemas.

/** Its lessons in the order someone plays them. */
export function listCourseLessons({ chapters }: Pick<CompanyCourse, "chapters">): CourseLesson[] {
  return chapters.flatMap(({ lessons }) => lessons);
}

type Taught = { chapters: readonly { lessons: readonly unknown[] }[] };

/** A course has a page of its own; a lesson by itself plays at once. */
export function isCourse({ chapters }: Taught): boolean {
  return chapters.flatMap(({ lessons }) => lessons).length > 1;
}

/** A lesson by itself is named as its card is. */
export function getPageLessonTitle({
  course,
  lesson,
}: {
  course: Taught & { title: string };
  lesson: { title: string };
}): string {
  return isCourse(course) ? lesson.title : course.title;
}
