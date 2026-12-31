import { type CompanyCourse } from "@zoonk/core/brands/lessons/company-course";
import { LessonRow } from "./lesson-row";
import { TitleRows } from "./title-rows";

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
  const hasPhotos = lessons.some(({ cover }) => cover.picture);

  return (
    <section className="flex flex-col gap-5 lg:gap-6">
      {name && <h2 className={PART_TITLE_CLASS}>{name}</h2>}
      <TitleRows hasPhotos={hasPhotos} items={lessons}>
        {(course) => <LessonRow course={course} hasPhotos={hasPhotos} home={home} />}
      </TitleRows>
    </section>
  );
}
