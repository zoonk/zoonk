import { type AcademyCourse } from "@zoonk/core/brands/academy/get-academy";
import { CourseCard } from "@zoonk/learner-web/company/course-card";
import { HowToList } from "@zoonk/learner-web/company/how-to-list";

/** What a product teaches: how to use it first, then the problems it helps with. */
export function ProductCourses({
  color,
  courses,
}: {
  color: string | null;
  courses: readonly AcademyCourse[];
}) {
  const howTo = courses.filter(({ kind }) => kind === "howTo");
  const ideas = courses.filter(({ kind }) => kind === "idea");

  return (
    <div className="flex flex-col gap-10 empty:hidden lg:gap-16">
      {howTo.length > 0 && (
        <HowToList className="lg:grid-cols-2" courses={howTo} coursesPath="/courses" />
      )}
      {ideas.length > 0 && (
        <ul className="grid gap-6 lg:grid-cols-3 lg:gap-y-10">
          {ideas.map((course) => (
            <li key={course.id}>
              <CourseCard color={color} course={course} href={`/courses/${course.slug}`} />
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
