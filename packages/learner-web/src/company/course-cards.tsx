import { type BrandCourse } from "@zoonk/core/brands/directory/contract";
import { cn } from "@zoonk/ui/lib/utils";
import { COURSE_GRID_CLASS } from "@zoonk/ui/patterns/company-page/company-page";
import { CourseCard, toCourseHref } from "./course-card";

/** How many small cards COURSE_GRID_CLASS puts side by side on a computer. */
const CARDS_IN_A_LINE = 3;

/** Courses with none leading. Too few to fill a line of cards, they lie two to a line instead. */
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
  const isShort = courses.length < CARDS_IN_A_LINE;

  return (
    <ul className={cn(COURSE_GRID_CLASS, isShort && "lg:grid-cols-2")}>
      {courses.map((course) => (
        <li key={course.id}>
          <CourseCard
            color={color}
            course={course}
            eyebrow={namesProduct ? course.product.name : undefined}
            href={toCourseHref({ course, coursesPath })}
            size={isShort ? "row" : "small"}
          />
        </li>
      ))}
    </ul>
  );
}
