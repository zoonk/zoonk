import { type LibraryCourse, formatLibraryCourse } from "./library-skills";

/** A learn goal written again reads the courses its plan teaches in, so it keeps their titles. */
export function formatPlanCourses(courses: readonly LibraryCourse[] = []): string | null {
  return courses.length > 0
    ? `PLAN_COURSES:\n${courses.map((course) => formatLibraryCourse(course)).join("\n")}`
    : null;
}
