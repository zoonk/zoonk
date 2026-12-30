import { db, foundRow } from "@zoonk/db";
import { findReleaseLessons, listReleaseNews } from "../../../library/products/release-news";
import { type BrandProduct } from "../contract";
import { offersLanguage, productWordsIn } from "./offered-language";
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

/** One product of a page, with what people do with it. Null when the page has no such product. */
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

  const [{ docsSource, uses, website, words }, updates] = await Promise.all([
    db.query.products
      .findFirst({
        columns: { website: true },
        where: { id: listed.id },
        with: {
          docsSource: { columns: { url: true } },
          uses: {
            columns: { id: true, topicId: true },
            orderBy: { position: "asc" },
            with: {
              words: {
                columns: { line: true, title: true },
                where: { language, use: { product: { organization: offersLanguage(language) } } },
              },
            },
          },
          words: productWordsIn(language),
        },
      })
      .then(foundRow),
    readUpdates({ id: listed.id, language }),
  ]);

  const courses = page.allCourses.filter(({ product }) => product.id === listed.id);

  const teaching = (topicId: string | null) =>
    courses.filter((course) => topicId && !course.isHowTo && course.topicId === topicId);

  return {
    ...listed,
    about: words[0]?.about ?? null,
    companyCourses: page.companyCourses.filter(({ product }) => product.id === listed.id),
    courses,
    helpUrl: docsSource?.url ?? null,
    howTo: courses.filter(({ isHowTo }) => isHowTo).map(({ id }) => id),
    updates,
    uses: uses.flatMap(({ id, topicId, words: [use] }) =>
      use ? [{ ...use, courseIds: teaching(topicId).map((course) => course.id), id }] : [],
    ),
    website,
  };
}
