import "server-only";
import { db, desc } from "@zoonk/db";
import { escapeLike } from "@zoonk/db/utils";
import { normalizeString } from "@zoonk/utils/string";
import { cacheLife, cacheTag } from "next/cache";
import { siteTag } from "../../cache/tags";
import { type ReleaseNews, listReleaseNews } from "../../library/products/release-news";
import { getAcademy } from "../academy/get-academy";
import { readPageParts } from "../directory/_utils/page-parts";
import { type ProductParts, readProductParts } from "../directory/_utils/product-parts";
import { PUBLIC_ANSWER } from "../problems/_utils/answered-problem";
import { listCompanyProducts } from "../products/list-company-products";

type Place = { language: string; organizationId: string };

const NEWS_LIMIT = 50;

function toRelease({ id, name, releasedAt, releasedMonthOnly }: ReleaseNews) {
  return {
    id,
    isThisYear: releasedAt.getUTCFullYear() === new Date().getUTCFullYear(),
    name,
    releasedMonthOnly,
    releasedOn: releasedAt.toISOString(),
  };
}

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

  const [parts, { writing }] = await Promise.all([
    readPageParts({ from: { company: true, zoonk: false }, language, organizationId }),
    getAcademy({ language, organizationId }),
  ]);

  return { ...parts, writing };
}

export type SiteProfile = Awaited<ReturnType<typeof getSiteProfile>>;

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

/** A company's releases, the newest first. */
export async function listSiteNews({ organizationId }: Pick<Place, "organizationId">) {
  "use cache";
  cacheLife("catalog");
  cacheTag(siteTag(organizationId));

  const releases = await listReleaseNews({
    now: new Date(),
    product: { organizationId },
    take: NEWS_LIMIT,
  });

  return releases.map((release) => {
    const { imageUrl, name, slug } = release.product;
    return { ...toRelease(release), product: { imageUrl, name, slug } };
  });
}

const SEARCH_LIMIT = 5;

/** A company's products, its courses and its written lessons, by name. */
export async function searchSite({ language, organizationId, query }: Place & { query: string }) {
  const words = normalizeString(query);

  if (!words) {
    return { courses: [], lessons: [], products: [] };
  }

  const [products, academy, lessons] = await Promise.all([
    listSiteProducts({ language, organizationId }),
    getAcademy({ language, organizationId }),
    db.query.lessons.findMany({
      columns: { id: true, title: true },
      limit: SEARCH_LIMIT,
      orderBy: (row) => [desc(row.createdAt), desc(row.id)],
      where: {
        contentStatus: "completed",
        homeChapter: { homeCourse: { ...PUBLIC_ANSWER, archivedAt: { isNull: true } } },
        language,
        normalizedTitle: { like: `%${escapeLike(words)}%` },
        organizationId,
        visibility: "public",
      },
    }),
  ]);

  const matches = <Row>(rows: readonly Row[], name: (row: Row) => string) =>
    rows.filter((row) => normalizeString(name(row)).includes(words)).slice(0, SEARCH_LIMIT);

  return {
    courses: matches(academy.courses, (course) => `${course.title} ${course.line}`).map(
      ({ id, slug, title }) => ({ id, slug, title }),
    ),
    lessons,
    products: matches(products, (product) => `${product.name} ${product.line ?? ""}`),
  };
}

export type SiteSearchResults = Awaited<ReturnType<typeof searchSite>>;
