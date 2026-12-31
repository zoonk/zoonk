import { type BrandCourse } from "@zoonk/core/brands/directory/contract";
import { type CompanyCourse } from "@zoonk/core/brands/lessons/company-course";
import { useExtracted } from "next-intl";
import { CourseRow } from "./lesson-row";
import { PART_TITLE_CLASS, ProductPart } from "./product-part";
import { NoLessons } from "./profile-empties";
import { TitleRows } from "./title-rows";

type Taught = {
  color: string | null;
  courses: readonly BrandCourse[];
  home: string;
  lessons: readonly CompanyCourse[];
};

function ZoonkCourses({
  color,
  courses,
  home,
  isAlone,
}: Omit<Taught, "lessons"> & { isAlone: boolean }) {
  const t = useExtracted();

  return (
    <section className="flex flex-col gap-5 lg:gap-6">
      {!isAlone && (
        <h2 className={PART_TITLE_CLASS}>
          {t({
            description:
              "On a company's page, over the courses Zoonk made about its products. “Zoonk” is our name.",
            message: "Courses by Zoonk",
          })}
        </h2>
      )}
      <TitleRows items={courses}>
        {(course) => <CourseRow color={color} course={course} home={home} />}
      </TitleRows>
    </section>
  );
}

export function LessonList({
  color,
  company,
  courses,
  home,
  lessons,
}: Taught & { company: { name: string } | null }) {
  const parts = [...Map.groupBy(lessons, ({ product }) => product.id).values()];

  /** The page's own name is over all of it already. */
  const toName = (part: readonly CompanyCourse[]) => {
    const name = part[0]?.product.name ?? null;
    return parts.length === 1 || (part === parts[0] && name === company?.name) ? null : name;
  };

  return (
    <>
      {parts.map((part, index) => (
        <ProductPart
          home={home}
          isFirst={index === 0}
          key={part[0]?.product.id}
          lessons={part}
          name={toName(part)}
        />
      ))}
      {courses.length > 0 && (
        <ZoonkCourses color={color} courses={courses} home={home} isAlone={lessons.length === 0} />
      )}
    </>
  );
}

export function ProductLessons(page: Taught) {
  return page.lessons.length + page.courses.length > 0 ? (
    <div className="flex min-w-0 flex-col gap-10 lg:gap-12">
      <LessonList {...page} company={null} />
    </div>
  ) : (
    <NoLessons />
  );
}
