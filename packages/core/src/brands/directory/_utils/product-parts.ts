import { db, foundRow } from "@zoonk/db";
import { findReleaseLessons, listReleaseNews } from "../../../library/products/release-news";
import { type BrandProduct } from "../contract";
import { type PageParts } from "./page-parts";

const MAX_UPDATES = 50;

export type ProductParts = Omit<BrandProduct, "brand">;

async function readUpdates({
  id,
  language,
}: {
  id: string;
  language: string;
}): Promise<BrandProduct["updates"]> {
  const releases = await listReleaseNews({ now: new Date(), product: { id }, take: MAX_UPDATES });

  const lessons = await findReleaseLessons({
    language,
    releaseIds: releases.map((release) => release.id),
  });

  return releases.map((release) => {
    const lesson = lessons.get(release.id);

    return {
      courseId: lesson?.courseId ?? null,
      courseSlug: lesson?.courseSlug ?? null,
      id: release.id,
      isMonthOnly: release.releasedMonthOnly,
      publishedAt: release.releasedAt.toISOString(),
      title: lesson?.title ?? release.name,
    };
  });
}

/** One product of a page. Null when the page has no such product. */
export async function readProductParts({
  language,
  page,
  productSlug,
}: {
  language: string;
  page: Pick<PageParts, "allCourses" | "companyCourses" | "products">;
  productSlug: string;
}): Promise<ProductParts | null> {
  const listed = page.products.find(({ slug }) => slug === productSlug);

  if (!listed) {
    return null;
  }

  const [{ docsSource, website }, updates] = await Promise.all([
    db.query.products
      .findFirst({
        columns: { website: true },
        where: { id: listed.id },
        with: { docsSource: { columns: { url: true } } },
      })
      .then(foundRow),
    readUpdates({ id: listed.id, language }),
  ]);

  const courses = page.allCourses.filter(({ product }) => product.id === listed.id);

  return {
    ...listed,
    about: null,
    companyCourses: page.companyCourses.filter(({ product }) => product.id === listed.id),
    courses,
    helpUrl: docsSource?.url ?? null,
    howTo: courses.filter(({ isHowTo }) => isHowTo).map(({ id }) => id),
    updates,
    uses: [],
    website,
  };
}
