import "server-only";
import { and, db, desc, eq, inArray, matching, tables } from "@zoonk/db";
import {
  findReleaseLessons,
  listReleaseNews,
  toReleaseTitle,
} from "../../../library/products/release-news";
import { type BrandNews } from "../../directory/contract";
import { getProductCourseWhere } from "../../directory/product-course";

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
          openingSlug: null,
          publishedAt: release.releasedAt.toISOString(),
          title: lesson?.title ?? toReleaseTitle(release),
        },
      ];
    }),
  );
}

async function findNewestCourses({ ids, language, of }: Asked) {
  const { createdAt, id, slug, title } = tables.courses;
  const owner = tables.courses[of];

  const courses = await db
    .selectDistinctOn([owner], { createdAt, id, owner, slug, title })
    .from(tables.courses)
    .where(matching.courses({ AND: [getProductCourseWhere(language), { [of]: { in: ids } }] }))
    .orderBy(owner, desc(createdAt), desc(id));

  return new Map(
    courses.map((course): [string | null, BrandNews] => [
      course.owner,
      {
        courseId: course.id,
        courseSlug: course.slug,
        openingSlug: null,
        publishedAt: course.createdAt.toISOString(),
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
        openingSlug: job.slug,
        publishedAt: job.createdAt.toISOString(),
        title: job.title,
      },
    ]),
  );
}

/** Each one's newest course, release that's already out, or job, by its id. */
export async function findNewestNews(asked: Asked): Promise<Map<string, BrandNews>> {
  if (asked.ids.length === 0) {
    return new Map();
  }

  const [courses, releases, jobs] = await Promise.all([
    findNewestCourses(asked),
    findNewestReleases(asked),
    findNewestJobs(asked),
  ]);

  return new Map(
    asked.ids.flatMap((id): [string, BrandNews][] => {
      const [newest] = [courses.get(id), releases.get(id), jobs.get(id)]
        .filter((news) => news !== undefined)
        .toSorted((one, other) => other.publishedAt.localeCompare(one.publishedAt));

      return newest ? [[id, newest]] : [];
    }),
  );
}
