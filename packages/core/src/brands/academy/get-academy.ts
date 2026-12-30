import "server-only";
import { type Filter, db } from "@zoonk/db";
import { cacheLife, cacheTag } from "next/cache";
import { siteTag } from "../../cache/tags";
import { PRODUCT_ORDER } from "../products/product-order";
import { COURSE_LESSONS_SELECT, listLessonTitles } from "./course-lessons";
import { LISTED_COURSE } from "./listed-course";
import { groupByTopic, topicsIn } from "./page-topics";

const PLACE = {
  columns: { courseId: true, kind: true, position: true },
  with: {
    course: { columns: { brandTopicId: true, imageUrl: true } },
    product: { columns: { id: true, name: true, slug: true } },
  },
} as const;

/** One language's courses, while the page is in it: they stay when the company turns it off, for when it's back. */
const inLanguage = (language: string) =>
  ({
    course: { organization: { brandSite: { languages: { arrayContains: [language] } } } },
    language,
  }) satisfies Filter<"academyCourses">;

/** What a visitor can open: not hidden or archived, and about a product the company still has. */
async function readCourses({
  organizationId,
  which,
}: {
  organizationId: string;
  which: Filter<"academyCourses">;
}) {
  const rows = await db.query.academyCourses.findMany({
    columns: { ...PLACE.columns, language: true },
    where: { AND: [LISTED_COURSE, which, { course: { organizationId } }] },
    with: {
      ...PLACE.with,
      course: {
        columns: {
          ...COURSE_LESSONS_SELECT.columns,
          brandTopicId: true,
          description: true,
          id: true,
          imageUrl: true,
          slug: true,
          title: true,
        },
        with: { ...COURSE_LESSONS_SELECT.with },
      },
      original: { ...PLACE },
    },
  });

  const placed = rows.flatMap(({ course, language, original, ...own }) => {
    const { courseId, kind, position, product, ...place } = original ?? { ...own, course };

    return kind && position !== null && product
      ? [
          {
            id: course.id,
            imageUrl: place.course.imageUrl,
            kind,
            language,
            lessons: listLessonTitles(course),
            line: course.description ?? "",
            placeId: courseId,
            position,
            product,
            slug: course.slug,
            title: course.title,
            topicId: place.course.brandTopicId,
          },
        ]
      : [];
  });

  // Two can share a position until someone moves one, so they stand as `setCourses` reads them.
  return placed
    .toSorted(
      (one, other) => one.position - other.position || (one.placeId < other.placeId ? -1 : 1),
    )
    .map(({ placeId: _placeId, ...course }) => course);
}

export type AcademyCourse = Awaited<ReturnType<typeof readCourses>>[number];

/**
 * The courses on a company's page in its order, as every place that shows them draws them: the ones
 * for what customers want to do, then how to use each product.
 */
export async function getAcademy({
  language,
  organizationId,
}: {
  language: string;
  organizationId: string;
}) {
  "use cache";
  cacheLife("catalog");
  cacheTag(siteTag(organizationId));

  const [listed, topics, products] = await Promise.all([
    readCourses({ organizationId, which: inLanguage(language) }),
    db.query.brandTopics.findMany({ ...topicsIn(language), where: { organizationId } }),
    db.query.products.findMany({
      columns: { id: true },
      orderBy: PRODUCT_ORDER,
      where: { archivedAt: { isNull: true }, organizationId },
    }),
  ]);

  const howTo = listed.filter(({ kind }) => kind === "howTo");

  const courses = [
    ...listed.filter(({ kind }) => kind === "why"),
    ...products.flatMap(({ id }) => howTo.filter(({ product }) => product.id === id)),
  ];

  return groupByTopic({ courses, topics });
}

export type Academy = Awaited<ReturnType<typeof getAcademy>>;

/**
 * The course at an address, in the reader's language, or in the address's own when it has no other.
 * The address in any language finds it, since a printed one opens on every reader's phone. Null once
 * it left the page, or when the company's page is in none of its languages.
 */
export async function getAcademyCourse({
  language,
  organizationId,
  slug,
}: {
  language: string;
  organizationId: string;
  slug: string;
}) {
  "use cache";
  cacheLife("catalog");
  cacheTag(siteTag(organizationId));

  const named = await db.query.academyCourses.findFirst({
    columns: { courseId: true, language: true, originalId: true },
    where: { course: { organizationId, slug } },
    with: {
      course: {
        columns: {},
        with: {
          organization: { columns: {}, with: { brandSite: { columns: { languages: true } } } },
        },
      },
    },
  });

  if (!named) {
    return null;
  }

  const id = named.originalId ?? named.courseId;
  const offered = named.course.organization?.brandSite?.languages ?? [];

  const versions = await readCourses({
    organizationId,
    which: { OR: [{ courseId: id }, { originalId: id }], language: { in: offered } },
  });

  // A link in a language the company turned off opens the course in one its page still has.
  const instead = offered.includes(named.language) ? [named.language] : offered;

  const course = [language, ...instead]
    .map((wanted) => versions.find((version) => version.language === wanted))
    .find((version) => version !== undefined);

  return course
    ? {
        ...course,
        slugs: Object.fromEntries(versions.map((version) => [version.language, version.slug])),
      }
    : null;
}
