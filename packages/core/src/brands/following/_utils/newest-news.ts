import "server-only";
import { and, db, desc, eq, inArray, matching, tables } from "@zoonk/db";
import {
  findReleaseLessons,
  listReleaseNews,
  toReleaseTitle,
} from "../../../library/products/release-news";
import { LISTED_COURSE } from "../../academy/listed-course";
import { type BrandNews } from "../../directory/contract";
import { getProductCourseWhere } from "../../directory/product-course";
import { LIVE_PAGE } from "../../lessons/page-lesson-where";

/** Whose news: a brand's, or one product's. */
type NewsOwner = "organizationId" | "productId";

type Asked = { ids: string[]; language: string; now: Date; of: NewsOwner };

/** The map keeps the last of each, and releases come newest first. */
function firstOfEach<Row>(rows: readonly Row[], key: (row: Row) => string | null) {
  return new Map(rows.toReversed().map((row) => [key(row), row]));
}

/** Each one's newest release, by what it teaches when a course already does. */
async function findNewestReleases({ ids, language, now, of }: Asked) {
  const releases = await listReleaseNews({
    newestOfEach: true,
    now,
    product: of === "productId" ? { id: { in: ids } } : { organizationId: { in: ids } },
  });

  const newest = firstOfEach(releases, ({ product }) =>
    of === "productId" ? product.id : product.organizationId,
  );

  const releaseIds = [...newest.values()].map(({ id }) => id);

  const [lessons, courses] = await Promise.all([
    findReleaseLessons({ language, releaseIds }),
    db.query.courses.findMany({
      columns: { id: true, productReleaseId: true, slug: true },
      where: {
        AND: [getProductCourseWhere(language), { productReleaseId: { in: [...releaseIds] } }],
      },
    }),
  ]);

  const teaching = new Map(courses.map((course) => [course.productReleaseId, course]));

  return new Map(
    [...newest].map(([id, release]): [string | null, BrandNews] => {
      const lesson = lessons.get(release.id);
      const course = teaching.get(release.id);

      return [
        id,
        {
          courseId: lesson?.courseId ?? course?.id ?? null,
          courseSlug: lesson?.courseSlug ?? course?.slug ?? null,
          lessonSlug: null,
          openingSlug: null,
          publishedAt: release.releasedAt.toISOString(),
          title: lesson?.title ?? toReleaseTitle(release),
        },
      ];
    }),
  );
}

/** Zoonk's own courses about it: what a company teaches itself is a lesson of its page. */
async function findNewestCourses({ ids, language, of }: Asked) {
  const { createdAt, id, slug, title } = tables.courses;
  const owner = tables.courses[of];

  const courses = await db
    .selectDistinctOn([owner], { createdAt, id, owner, slug, title })
    .from(tables.courses)
    .where(
      matching.courses({
        AND: [getProductCourseWhere(language), { academyCourse: false, [of]: { in: ids } }],
      }),
    )
    .orderBy(owner, desc(createdAt), desc(id));

  return new Map(
    courses.map((course): [string | null, BrandNews] => [
      course.owner,
      {
        courseId: course.id,
        courseSlug: course.slug,
        lessonSlug: null,
        openingSlug: null,
        publishedAt: course.createdAt.toISOString(),
        title: course.title,
      },
    ]),
  );
}

/** Each one's newest lesson on the company's page, in the reader's language. A series opens at its start. */
async function findNewestLessons({ ids, language, of }: Asked) {
  const listed = await db.query.academyCourses.findMany({
    columns: { createdAt: true, productId: true },
    orderBy: (row) => [desc(row.createdAt), desc(row.courseId)],
    where: {
      AND: [
        LISTED_COURSE,
        {
          course: {
            courseChapters: { chapter: { lessons: { lesson: { contentStatus: "completed" } } } },
            organization: LIVE_PAGE,
          },
          language,
        },
        of === "organizationId"
          ? { course: { organizationId: { in: ids } } }
          : { OR: [{ productId: { in: ids } }, { original: { productId: { in: ids } } }] },
      ],
    },
    with: {
      course: { columns: { organizationId: true, slug: true, title: true } },
      original: { columns: { productId: true } },
    },
  });

  const newest = firstOfEach(listed, ({ course, original, productId }) =>
    of === "organizationId" ? course.organizationId : (original?.productId ?? productId),
  );

  return new Map(
    [...newest].map(([id, { course, createdAt }]): [string | null, BrandNews] => [
      id,
      {
        courseId: null,
        courseSlug: null,
        lessonSlug: course.slug,
        openingSlug: null,
        publishedAt: createdAt.toISOString(),
        title: course.title,
      },
    ]),
  );
}

/** Each one's newest job people can apply to: a brand's, or one that works on a product. */
async function findNewestJobs({ ids, of }: Asked) {
  const { createdAt, id, slug, title } = tables.brandOpenings;
  const isBrand = of === "organizationId";
  const owner = isBrand ? tables.brandOpenings.organizationId : tables.openingProducts.productId;

  const jobs = await db
    .selectDistinctOn([owner], { createdAt, owner, slug, title })
    .from(tables.brandOpenings)
    .leftJoin(tables.openingProducts, eq(tables.openingProducts.openingId, id))
    .where(and(matching.brandOpenings({ status: "open" }), inArray(owner, ids)))
    .orderBy(owner, desc(createdAt), desc(id));

  return new Map(
    jobs.map((job): [string | null, BrandNews] => [
      job.owner,
      {
        courseId: null,
        courseSlug: null,
        lessonSlug: null,
        openingSlug: job.slug,
        publishedAt: job.createdAt.toISOString(),
        title: job.title,
      },
    ]),
  );
}

/** Each one's newest lesson, course, release that's already out, or job, by its id. */
export async function findNewestNews(asked: Asked): Promise<Map<string, BrandNews>> {
  if (asked.ids.length === 0) {
    return new Map();
  }

  const [lessons, courses, releases, jobs] = await Promise.all([
    findNewestLessons(asked),
    findNewestCourses(asked),
    findNewestReleases(asked),
    findNewestJobs(asked),
  ]);

  return new Map(
    asked.ids.flatMap((id): [string, BrandNews][] => {
      const [newest] = [lessons.get(id), courses.get(id), releases.get(id), jobs.get(id)]
        .filter((news) => news !== undefined)
        .toSorted((one, other) => other.publishedAt.localeCompare(one.publishedAt));

      return newest ? [[id, newest]] : [];
    }),
  );
}
