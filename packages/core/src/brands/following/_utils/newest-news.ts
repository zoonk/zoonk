import "server-only";
import { db, desc, matching, tables } from "@zoonk/db";
import {
  findReleaseLessons,
  listReleaseNews,
  toReleaseTitle,
} from "../../../library/products/release-news";
import { type BrandNews } from "../../directory/contract";
import { getProductCourseWhere } from "../../directory/product-course";

/** Whose news: a brand's, or one product's. */
export type NewsOwner = "organizationId" | "productId";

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
        publishedAt: course.createdAt.toISOString(),
        title: course.title,
      },
    ]),
  );
}

/** Each one's newest course or release that's already out, by its id. */
export async function findNewestNews(asked: Asked): Promise<Map<string, BrandNews>> {
  if (asked.ids.length === 0) {
    return new Map();
  }

  const [courses, releases] = await Promise.all([
    findNewestCourses(asked),
    findNewestReleases(asked),
  ]);

  return new Map(
    asked.ids.flatMap((id): [string, BrandNews][] => {
      const course = courses.get(id);
      const release = releases.get(id);

      const newest =
        release && (!course || release.publishedAt > course.publishedAt) ? release : course;

      return newest ? [[id, newest]] : [];
    }),
  );
}
