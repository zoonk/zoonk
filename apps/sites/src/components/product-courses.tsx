import { OWN_LIST_COURSES } from "@zoonk/core/brands/academy/own-list";
import { type BrandCourse } from "@zoonk/core/brands/directory/contract";
import { CourseCards } from "@zoonk/learner-web/company/course-cards";
import { HowToList } from "@zoonk/learner-web/company/how-to-list";

/** What a product teaches: how to use it first, then the problems it helps with. */
export function ProductCourses({
  color,
  courses,
}: {
  color: string | null;
  courses: readonly BrandCourse[];
}) {
  const guides = courses.filter(({ isHowTo }) => isHowTo);
  const ideas = courses.filter(({ isHowTo }) => !isHowTo);

  // As on the company's page, only a product with enough of them to have an order numbers them.
  const isNumbered = guides.length >= OWN_LIST_COURSES;
  const cards = isNumbered ? ideas : [...guides, ...ideas];

  return (
    <div className="flex flex-col gap-10 empty:hidden">
      {isNumbered && <HowToList courses={guides} coursesPath="/courses" />}
      {cards.length > 0 && <CourseCards color={color} courses={cards} coursesPath="/courses" />}
    </div>
  );
}
