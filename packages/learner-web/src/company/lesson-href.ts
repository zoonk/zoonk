import { type CompanyCourse } from "@zoonk/core/brands/lessons/company-course";
import { isCourse } from "@zoonk/core/brands/lessons/course-lessons";

/** `home` is where the app keeps the company's pages: `/b/acme`, or nothing on its own site. */
export function getLessonHref({
  courseSlug,
  home,
  lessonSlug,
}: {
  courseSlug: string;
  home: string;
  /** Null for a lesson by itself. */
  lessonSlug: string | null;
}): string {
  const path = `${home}/lessons/${courseSlug}`;
  return lessonSlug === null ? path : `${path}/${lessonSlug}`;
}

export function getCourseHref({
  course,
  home,
}: {
  course: Pick<CompanyCourse, "chapters" | "slug">;
  home: string;
}): string {
  return isCourse(course)
    ? `${home}/courses/${course.slug}`
    : getLessonHref({ courseSlug: course.slug, home, lessonSlug: null });
}

export function getZoonkCourseHref({ home, slug }: { home: string; slug: string }): string {
  return `${home}/c/${slug}`;
}
