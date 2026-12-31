import "server-only";
import { normalizeString } from "@zoonk/utils/string";
import { cacheLife, cacheTag } from "next/cache";
import { siteTag } from "../../cache/tags";
import { readPageParts } from "../directory/_utils/page-parts";
import { type ProductParts, readProductParts } from "../directory/_utils/product-parts";
import { getPageLessonTitle, isCourse, listCourseLessons } from "../lessons/company-course";
import { listCompanyCourses } from "../lessons/company-courses";
import { listCompanyProducts } from "../products/list-company-products";

export type { PageParts } from "../directory/_utils/page-parts";

type Place = { language: string; organizationId: string };

/** What a company offers, in its page's order, each with the line its page says in this language. */
export async function listSiteProducts({ language, organizationId }: Place) {
  "use cache";
  cacheLife("catalog");
  cacheTag(siteTag(organizationId));

  const products = await listCompanyProducts({ language, organizationId });
  return products.map(({ description: _description, ...product }) => product);
}

/** What the company's own page is made of. Whoever calls it checks that the reader may open it. */
export async function getSiteProfile({ language, organizationId }: Place) {
  "use cache";
  cacheLife("catalog");
  cacheTag(siteTag(organizationId));

  return readPageParts({ from: { company: true, zoonk: false }, language, organizationId });
}

/** One product of the company's own page, on the same rule. */
export async function getSiteProduct({
  productSlug,
  ...place
}: Place & { productSlug: string }): Promise<ProductParts | null> {
  "use cache";
  cacheLife("catalog");
  cacheTag(siteTag(place.organizationId));

  const page = await getSiteProfile(place);
  return readProductParts({ language: place.language, page, productSlug });
}

const SEARCH_LIMIT = 5;

export async function searchSite({ language, organizationId, query }: Place & { query: string }) {
  const words = normalizeString(query);

  if (!words) {
    return { lessons: [], products: [] };
  }

  const [products, courses] = await Promise.all([
    listSiteProducts({ language, organizationId }),
    listCompanyCourses({ language, organizationId }),
  ]);

  const matches = <Row>(rows: readonly Row[], name: (row: Row) => string) =>
    rows.filter((row) => normalizeString(name(row)).includes(words)).slice(0, SEARCH_LIMIT);

  const lessons = courses.flatMap((course) =>
    listCourseLessons(course).map((lesson) => ({
      courseSlug: course.slug,
      id: lesson.id,
      lessonSlug: isCourse(course) ? lesson.slug : null,
      title: getPageLessonTitle({ course, lesson }),
    })),
  );

  return {
    lessons: matches(lessons, ({ title }) => title),
    products: matches(products, (product) => `${product.name} ${product.line ?? ""}`),
  };
}

export type SiteSearchResults = Awaited<ReturnType<typeof searchSite>>;
