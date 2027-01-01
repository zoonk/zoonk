/** On a lesson's address: the course someone opened it from. */
export const COURSE_PARAM = "course";
/** On a lesson's address: it opens at what it lacks to be published. */
export const MISSING_PARAM = "missing";

/** Where a lesson of a course is changed. One of the page's says which course to go back to. */
export function toLessonHref({
  courseId,
  id,
  teamOnly,
}: {
  courseId: string;
  id: string;
  teamOnly: boolean;
}): string {
  return teamOnly
    ? `/dashboard/courses/${courseId}/${id}`
    : `/dashboard/lessons/${id}?${COURSE_PARAM}=${courseId}`;
}
