import "server-only";
import { prisma } from "@zoonk/db";
import { type BrandNews } from "../../directory/contract";
import { getProductCourseWhere } from "../../directory/list-brands";

/** Each brand's newest course or release that's already out, by its organization. */
export async function findNewestNews({
  language,
  now,
  organizationIds,
}: {
  language: string;
  now: Date;
  organizationIds: string[];
}): Promise<Map<string, BrandNews>> {
  if (organizationIds.length === 0) {
    return new Map();
  }

  const [courses, releases] = await Promise.all([
    prisma.course.findMany({
      distinct: ["organizationId"],
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      select: { createdAt: true, id: true, organizationId: true, slug: true, title: true },
      where: {
        AND: [getProductCourseWhere(language), { organizationId: { in: organizationIds } }],
      },
    }),
    prisma.productRelease.findMany({
      orderBy: [{ releasedAt: "asc" }, { id: "asc" }],
      select: {
        courses: {
          select: { id: true, slug: true },
          take: 1,
          where: getProductCourseWhere(language),
        },
        name: true,
        product: { select: { organizationId: true } },
        releasedAt: true,
      },
      where: { product: { organizationId: { in: organizationIds } }, releasedAt: { lte: now } },
    }),
  ]);

  const byRelease = new Map(releases.map((release) => [release.product.organizationId, release]));
  const byCourse = new Map(courses.map((course) => [course.organizationId, course]));

  return new Map(
    organizationIds.flatMap((id): [string, BrandNews][] => {
      const course = byCourse.get(id);
      const release = byRelease.get(id);

      if (release?.releasedAt && (!course || release.releasedAt > course.createdAt)) {
        const teaching = release.courses[0];

        return [
          [
            id,
            {
              courseId: teaching?.id ?? null,
              courseSlug: teaching?.slug ?? null,
              publishedAt: release.releasedAt.toISOString(),
              title: release.name,
            },
          ],
        ];
      }

      return course
        ? [
            [
              id,
              {
                courseId: course.id,
                courseSlug: course.slug,
                publishedAt: course.createdAt.toISOString(),
                title: course.title,
              },
            ],
          ]
        : [];
    }),
  );
}
