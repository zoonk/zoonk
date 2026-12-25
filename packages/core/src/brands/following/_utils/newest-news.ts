import "server-only";
import { db, desc, matching, tables } from "@zoonk/db";
import {
  findReleaseLessons,
  listReleaseNews,
  toReleaseTitle,
} from "../../../library/products/release-news";
import { type BrandNews } from "../../directory/contract";
import { getProductCourseWhere } from "../../directory/list-brands";

type Asked = { language: string; now: Date; organizationIds: string[] };

/** The map keeps the last of each, and releases come newest first. */
function firstOfEach<Row>(rows: readonly Row[], key: (row: Row) => string | null) {
  return new Map(rows.toReversed().map((row) => [key(row), row]));
}

/** Each brand's newest release, by what it teaches when a course already does. */
async function findNewestReleases({ language, now, organizationIds }: Asked) {
  const releases = await listReleaseNews({
    newestOfEach: true,
    now,
    product: { organizationId: { in: organizationIds } },
  });

  const newest = firstOfEach(releases, (release) => release.product.organizationId);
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
    [...newest].map(([organizationId, release]): [string | null, BrandNews] => {
      const lesson = lessons.get(release.id);
      const course = teaching.get(release.id);

      return [
        organizationId,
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

async function findNewestCourses({ language, organizationIds }: Asked) {
  const { createdAt, id, organizationId, slug, title } = tables.courses;

  const courses = await db
    .selectDistinctOn([organizationId], { createdAt, id, organizationId, slug, title })
    .from(tables.courses)
    .where(
      matching.courses({
        AND: [getProductCourseWhere(language), { organizationId: { in: organizationIds } }],
      }),
    )
    .orderBy(organizationId, desc(createdAt), desc(id));

  return new Map(
    courses.map((course): [string | null, BrandNews] => [
      course.organizationId,
      {
        courseId: course.id,
        courseSlug: course.slug,
        publishedAt: course.createdAt.toISOString(),
        title: course.title,
      },
    ]),
  );
}

/** Each brand's newest course or release that's already out, by its organization. */
export async function findNewestNews(asked: Asked): Promise<Map<string, BrandNews>> {
  if (asked.organizationIds.length === 0) {
    return new Map();
  }

  const [courses, releases] = await Promise.all([
    findNewestCourses(asked),
    findNewestReleases(asked),
  ]);

  return new Map(
    asked.organizationIds.flatMap((id): [string, BrandNews][] => {
      const course = courses.get(id);
      const release = releases.get(id);

      const newest =
        release && (!course || release.publishedAt > course.publishedAt) ? release : course;

      return newest ? [[id, newest]] : [];
    }),
  );
}
