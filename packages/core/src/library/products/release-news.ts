import "server-only";
import { type Product, type ProductRelease, db, desc } from "@zoonk/db";
import { normalizeString } from "@zoonk/utils/string";
import { whatsNewKey } from "./whats-new-key";

const NEWS_SELECT = {
  columns: { id: true, name: true, releasedAt: true, releasedMonthOnly: true },
  with: {
    product: {
      columns: { id: true, imageUrl: true, name: true, organizationId: true, slug: true },
    },
  },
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
  product: { id: string | { in: string[] } } | { organizationId: string | { in: string[] } };
  take?: number;
}): Promise<ReleaseNews[]> {
  const rows = await db.query.productReleases.findMany({
    ...NEWS_SELECT,
    limit: newestOfEach ? undefined : take,
    orderBy: (row) => [desc(row.releasedAt), desc(row.id)],
    where: {
      product: { ...product, archivedAt: { isNull: true } },
      releasedAt: { isNotNull: true, lte: now },
    },
  });

  const products = new Set<string>();

  const news = rows.flatMap(({ releasedAt, ...row }) => {
    if (!releasedAt || (newestOfEach && products.has(row.product.id))) {
      return [];
    }

    products.add(row.product.id);
    return [{ ...row, releasedAt }];
  });

  return news.slice(0, take);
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
      : await db.query.chapters.findMany({
          columns: { identityKey: true, title: true },
          where: {
            homeCourse: {
              archivedAt: { isNull: true },
              isPublished: true,
              language,
              userId: { isNull: true },
              visibility: "public",
            },
            identityKey: { in: [...keys.keys()] },
            lessons: { lesson: { setAsideAt: { isNull: true }, visibility: "public" } },
            outlineStatus: "completed",
            visibility: "public",
          },
          with: { homeCourse: { columns: { id: true, slug: true } } },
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
