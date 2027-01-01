import { type CompanyCourse, isCourse } from "@zoonk/core/brands/lessons/company-course";
import { CompanyCourseRow, LessonRow } from "./lesson-row";
import { CourseRows, TitleRows } from "./title-rows";

export const PART_TITLE_CLASS = "text-section lg:text-2xl lg:leading-8";

/** What one product's lessons are: why it's worth having, then each thing people do with it. */
export function ProductPart({
  home,
  lessons,
  name,
}: {
  home: string;
  lessons: readonly CompanyCourse[];
  name: string | null;
}) {
  const courses = lessons.filter((lesson) => isCourse(lesson));
  const alone = lessons.filter((lesson) => !isCourse(lesson));
  const hasPhotos = alone.some(({ cover }) => cover.picture);

  return (
    <section className="flex flex-col gap-5 lg:gap-6">
      {name && <h2 className={PART_TITLE_CLASS}>{name}</h2>}
      <div className="flex flex-col gap-8 lg:gap-12">
        {courses.length > 0 && (
          <CourseRows items={courses}>
            {(course) => <CompanyCourseRow course={course} home={home} />}
          </CourseRows>
        )}
        {alone.length > 0 && (
          <TitleRows hasPhotos={hasPhotos} items={alone}>
            {(course) => <LessonRow course={course} hasPhotos={hasPhotos} home={home} />}
          </TitleRows>
        )}
      </div>
    </section>
  );
}
