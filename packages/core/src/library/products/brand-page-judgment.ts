import "server-only";
import {
  type BrandPageKind,
  type JudgedBrand,
  type JudgedPage,
  judgeBrandPage,
} from "@zoonk/ai/tasks/research/brand-page-kind";
import { safeAsync } from "@zoonk/utils/error";
import { type ResearchAnalytics } from "../sources/research-analytics";
import { readJudgedPage } from "./inspected-page";
import { type ProductSites } from "./product-proofs";
import { needsOwnerJudgment } from "./product-sites";
import { toRegistrableDomain } from "./registrable-domain";

/** Internal workflow bridge for research: what one page is for the brand a tie would give the product. */
export function judgeProductBrandPage(input: {
  analytics: ResearchAnalytics;
  brand: JudgedBrand;
  page: JudgedPage;
  product: string;
}): Promise<BrandPageKind> {
  return judgeBrandPage(input);
}

/**
 * Internal workflow bridge for research: whether a docs or releases page is the brand's own page
 * about the product, so a forum post or a user's page on the brand's domain never feeds the
 * product's course or its releases.
 */
export async function isBrandsOwnPage({
  analytics,
  brand,
  product,
  sites,
  url,
}: {
  analytics: ResearchAnalytics;
  brand: JudgedBrand;
  product: string;
  sites: ProductSites;
  url: string;
}): Promise<boolean> {
  if (!needsOwnerJudgment({ sites, url })) {
    return true;
  }

  const { data: page, error } = await safeAsync(() => readJudgedPage(url));

  // A page that doesn't answer now is left to storing, which meets the same failure and fails the
  // run, so a product is never saved looking fresh without its releases page.
  if (error) {
    return true;
  }

  if (!page) {
    return false;
  }

  // On the product's own site the question is whether its owner wrote the page, not whether it names
  // the brand: a framework's docs rarely do.
  const owner =
    toRegistrableDomain(url) === sites.brand.domain
      ? brand
      : { domain: sites.product.domain, title: "", topHeading: "" };

  const kind = await judgeBrandPage({ analytics, brand: owner, page, product });
  return kind === "makesThisProduct";
}
