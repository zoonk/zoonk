import "server-only";
import { cacheLife, cacheTag } from "next/cache";
import { siteTag } from "../../cache/tags";
import { readPageParts } from "../directory/_utils/page-parts";
import { type ProductParts, readProductParts } from "../directory/_utils/product-parts";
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
