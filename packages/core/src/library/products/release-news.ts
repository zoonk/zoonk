import "server-only";
import { type Product, type ProductRelease, prisma } from "@zoonk/db";
import { normalizeString } from "@zoonk/utils/string";
import { whatsNewKey } from "./whats-new-key";

const NEWS_SELECT = {
  id: true,
  name: true,
  product: { select: { id: true, imageUrl: true, name: true, organizationId: true, slug: true } },
  releasedAt: true,
  releasedMonthOnly: true,
} as const;

export type ReleaseNews = Pick<ProductRelease, "id" | "name" | "releasedMonthOnly"> & {
  product: Pick<Product, "id" | "imageUrl" | "name" | "organizationId" | "slug">;
  releasedAt: Date;
};

/** Releases already out, the newest first. One still ahead, or that no page dates, isn't news yet. */
export async function listReleaseNews({
  newestOfEach = false,
  now,
  product,
  take,
}: {
  /** Only each product's newest. */
  newestOfEach?: boolean;
  now: Date;
  product: { id: string } | { organizationId: string | { in: string[] } };
  take?: number;
}): Promise<ReleaseNews[]> {
  const rows = await prisma.productRelease.findMany({
    distinct: newestOfEach ? ["productId"] : undefined,
    orderBy: [{ releasedAt: "desc" }, { id: "desc" }],
    select: NEWS_SELECT,
    take,
    where: { product: { ...product, archivedAt: null }, releasedAt: { lte: now, not: null } },
  });

  return rows.flatMap(({ releasedAt, ...row }) => (releasedAt ? [{ ...row, releasedAt }] : []));
}

/** A release by a name that stands alone: "Trail rack 2", and "Trail rack 2.1" for one named "2.1". */
export function toReleaseTitle({ name, product }: Pick<ReleaseNews, "name" | "product">): string {
  return normalizeString(name).includes(normalizeString(product.name))
    ? name
    : `${product.name} ${name}`;
}

export type ReleaseLesson = { courseId: string; courseSlug: string; title: string };

/** The "What's new" chapter each release brought to a public course, by release. */
export async function findReleaseLessons({
  language,
  releaseIds,
}: {
  language: string;
  releaseIds: readonly string[];
}): Promise<Map<string, ReleaseLesson>> {
  const keys = new Map(
    releaseIds.map((releaseId) => [whatsNewKey({ audience: null, releaseId }), releaseId]),
  );

  const chapters =
    keys.size === 0
      ? []
      : await prisma.chapter.findMany({
          select: {
            homeCourse: { select: { id: true, slug: true } },
            identityKey: true,
            title: true,
          },
          where: {
            homeCourse: {
              archivedAt: null,
              isPublished: true,
              language,
              userId: null,
              visibility: "public",
            },
            identityKey: { in: [...keys.keys()] },
            lessons: { some: { lesson: { setAsideAt: null, visibility: "public" } } },
            outlineStatus: "completed",
            visibility: "public",
          },
        });

  return new Map(
    chapters.flatMap(({ homeCourse, identityKey, title }): [string, ReleaseLesson][] => {
      const releaseId = keys.get(identityKey ?? "");

      return releaseId && homeCourse
        ? [[releaseId, { courseId: homeCourse.id, courseSlug: homeCourse.slug, title }]]
        : [];
    }),
  );
}
