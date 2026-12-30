import { type Filter, desc, getOpenCourseWhere, sql, tables } from "@zoonk/db";
import { COMPANY_WRITER } from "../../../library/courses/whole-course";
import { type BrandCourse } from "../contract";
import { ABOUT_A_PRODUCT, getProductCourseWhere } from "../product-course";

const MAX_COURSES = 24;

/** The courses Zoonk wrote about a brand's products, and not the company. */
const WRITTEN_BY_ZOONK = {
  ...ABOUT_A_PRODUCT,
  OR: [{ model: { isNull: true } }, { model: { ne: COMPANY_WRITER } }],
  academyCourse: false,
  productId: { isNotNull: true },
} satisfies Filter<"courses">;

/** The ones people can open, some before their details are written and the catalog lists them. */
export const OPEN_ZOONK_COURSE = getOpenCourseWhere({ ...WRITTEN_BY_ZOONK, visibility: "public" });

/** The ones in Zoonk's catalog. */
export function getZoonkCourseWhere(language?: string): Filter<"courses"> {
  return { ...WRITTEN_BY_ZOONK, AND: [getProductCourseWhere(language)] };
}

/** Null while one of its chapters has no lesson yet, so nobody reads a count that grows. */
function countLessons({ id }: Pick<typeof tables.courses, "id">) {
  const { chapterLessons, courseChapters } = tables;

  return sql<number | null>`(
    SELECT CASE WHEN bool_and(chapter.lessons > 0) THEN sum(chapter.lessons)::int END
    FROM (
      SELECT (
        SELECT count(*) FROM ${chapterLessons}
        WHERE ${chapterLessons.chapterId} = ${courseChapters.chapterId}
      ) AS lessons
      FROM ${courseChapters} WHERE ${courseChapters.courseId} = ${id}
    ) chapter
  )`;
}

/** The newest first. */
export const zoonkCoursesIn = ({
  language,
  organizationId,
}: {
  language: string;
  organizationId: string;
}) =>
  ({
    columns: {
      brandTopicId: true,
      description: true,
      id: true,
      imageUrl: true,
      slug: true,
      title: true,
    },
    extras: { lessonCount: countLessons },
    limit: MAX_COURSES,
    orderBy: (row: typeof tables.courses) => [desc(row.createdAt), desc(row.id)],
    where: { ...getZoonkCourseWhere(language), organizationId },
    with: { product: { columns: { id: true, name: true, slug: true } } },
  }) as const;

type ZoonkCourse = Pick<BrandCourse, "id" | "imageUrl" | "lessonCount" | "slug" | "title"> & {
  brandTopicId: string | null;
  description: string | null;
  product: BrandCourse["product"] | null;
};

export function toZoonkCourse({
  brandTopicId,
  description,
  id,
  imageUrl,
  lessonCount,
  product,
  slug,
  title,
}: ZoonkCourse): BrandCourse[] {
  return product && description
    ? [
        {
          byZoonk: true,
          id,
          imageUrl,
          isHowTo: false,
          lessonCount,
          lessons: [],
          line: description,
          product,
          slug,
          title,
          topicId: brandTopicId,
        },
      ]
    : [];
}
