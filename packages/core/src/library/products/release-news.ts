import "server-only";
import { type Filter, type Product, type ProductRelease, and, prisma, related } from "@zoonk/db";
import { normalizeString } from "@zoonk/utils/string";
import { whatsNewKey } from "./whats-new-key";

export type ReleaseNews = Pick<ProductRelease, "id" | "name" | "releasedMonthOnly"> & {
  product: Pick<Product, "id" | "imageUrl" | "name" | "organizationId" | "slug">;
  releasedAt: Date;
};

type NewsScope = { id: string } | { organizationId: string | { in: string[] } };

function isOf(product: Parameters<Filter<"Product">>[0], scope: NewsScope) {
  if ("id" in scope) {
    return product.id.eq(scope.id);
  }

  const { organizationId } = scope;

  return typeof organizationId === "string"
    ? product.organizationId.eq(organizationId)
    : product.organizationId.in(organizationId.in);
}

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
  product: NewsScope;
  take?: number;
}): Promise<ReleaseNews[]> {
  const rows = await prisma.orm.public.ProductRelease.where((release) =>
    and(
      release.product.some((row) => and(isOf(row, product), row.archivedAt.isNull())),
      release.releasedAt.lte(now),
    ),
  )
    .orderBy([(release) => release.releasedAt.desc(), (release) => release.id.desc()])
    .with((releases) => !newestOfEach && take !== undefined && releases.limit(take))
    .select("id", "name", "releasedAt", "releasedMonthOnly")
    .include("product", (row) => row.select("id", "imageUrl", "name", "organizationId", "slug"))
    .all();

  const news = rows.flatMap(({ product: released, releasedAt, ...row }) =>
    releasedAt ? [{ ...row, product: related(released), releasedAt }] : [],
  );

  if (!newestOfEach) {
    return news;
  }

  const newest = new Map(news.toReversed().map((release) => [release.product.id, release]));
  return news.filter((release) => newest.get(release.product.id) === release).slice(0, take);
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
      : await prisma.orm.public.Chapter.where((row) =>
          and(
            row.homeCourse.some((homeCourse) =>
              and(
                homeCourse.archivedAt.isNull(),
                homeCourse.isPublished.eq(true),
                homeCourse.language.eq(language),
                homeCourse.userId.isNull(),
                homeCourse.visibility.eq("public"),
              ),
            ),
            row.identityKey.in([...keys.keys()]),
            row.lessons.some((lesson) =>
              lesson.lesson.some((lessonRow) =>
                and(lessonRow.setAsideAt.isNull(), lessonRow.visibility.eq("public")),
              ),
            ),
            row.outlineStatus.eq("completed"),
            row.visibility.eq("public"),
          ),
        )
          .select("identityKey", "title")
          .include("homeCourse", (homeCourse) => homeCourse.select("id", "slug"))
          .all();

  return new Map(
    chapters.flatMap(({ homeCourse, identityKey, title }): [string, ReleaseLesson][] => {
      const releaseId = keys.get(identityKey ?? "");

      return releaseId && homeCourse
        ? [[releaseId, { courseId: homeCourse.id, courseSlug: homeCourse.slug, title }]]
        : [];
    }),
  );
}
