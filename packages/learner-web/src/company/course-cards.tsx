import { type BrandCourse } from "@zoonk/core/brands/directory/contract";
import { CourseCard, toCourseHref } from "./course-card";

/**
 * Courses with none leading, each with its picture beside its words, as on a phone. Two to a line on
 * a computer, any number of them leaves no hole, and they weigh less than the problems above them.
 */
export function CourseCards({
  color,
  courses,
  coursesPath,
  namesProduct = false,
}: {
  color: string | null;
  courses: readonly BrandCourse[];
  /** Where this app keeps a company's courses, before each one's slug. */
  coursesPath: string;
  /** Says each course's product over its title, where the group holds several. */
  namesProduct?: boolean;
}) {
  return (
    <ul className="grid gap-6 lg:grid-cols-2 lg:gap-y-10">
      {courses.map((course) => (
        <li key={course.id}>
          <CourseCard
            color={color}
            course={course}
            eyebrow={namesProduct ? course.product.name : undefined}
            href={toCourseHref({ course, coursesPath })}
            size="row"
          />
        </li>
      ))}
    </ul>
  );
}
