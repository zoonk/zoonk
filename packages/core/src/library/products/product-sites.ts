import "server-only";
import { prisma } from "@zoonk/db";
import { PermanentDocumentError } from "../sources/fetch-document";
import {
  inspectBrandHome,
  listBrandDomains,
  pickReachablePages,
  proveTie,
  toJudgedBrand,
  toSites,
} from "./brand-proofs";
import {
  type Fetched,
  type InspectedPage,
  inspectAll,
  isReadable,
  toJudgedPage,
} from "./inspected-page";
import { toNameKey } from "./product-keys";
import { listProductPageIds } from "./product-pages";
import {
  type ProductSites,
  type SiteCandidate,
  type SiteInspection,
  toPageKindKey,
} from "./product-proofs";
import { toRegistrableDomain } from "./registrable-domain";
import { isDomainHome, isSamePage, readPathUnder, toHost, toPath } from "./site-addresses";

/** What a code host's maker publishes, on GitHub's and GitLab's paths alike. */
const RELEASES_PATH = /^(?:\/-)?\/(?:releases|tags)(?:\/|$)/u;
const RELEASES_PAGE = /\/(?:releases|tags)$/u;
/** Where anyone may write on a code host, even when the product page links straight to it. */
const COLLABORATION_PATH = /\/(?:issues|discussions|pulls?|merge_requests|wikis?)(?:\/|$)/u;

/**
 * Under a page with a path, such as a code repository where anyone may open an issue or a pull
 * request, only what its maker publishes counts: the page itself and its releases and tags. A
 * homepage link would make its whole host official, so it counts for nothing.
 */
function isPublishedAt({ link, url }: { link: string; url: string }): boolean {
  const rest = readPathUnder({ base: link, url });

  return (
    rest !== null &&
    toPath(link) !== "" &&
    !COLLABORATION_PATH.test(toPath(url)) &&
    (rest === "" || RELEASES_PATH.test(rest) || RELEASES_PAGE.test(toPath(link)))
  );
}

/**
 * Docs and releases pages count on the brand's domain or the product's site, or under an address the
 * product page links to, such as its code repository's releases.
 */
export function isOfficialPage({ sites, url }: { sites: ProductSites; url: string }): boolean {
  const domain = toRegistrableDomain(url);
  const { product } = sites;

  return (
    domain !== null &&
    (domain === sites.brand.domain ||
      (sites.brand.evidence !== null && isSamePage(url, sites.brand.evidence)) ||
      (toPath(product.url) === "" && domain === product.domain) ||
      [product.url, ...product.links].some((link) => isPublishedAt({ link, url })))
  );
}

/** A page that failed for a reason worth retrying fails the step when nothing else answered. */
function throwIfOnlyTransient(fetched: readonly Fetched[]): void {
  const transient = fetched.find(
    (result) => result.error && !(result.error instanceof PermanentDocumentError),
  );

  if (transient && !fetched.some((result) => isReadable(result.page))) {
    throw transient.error;
  }
}

async function inspectCandidate({
  brandName,
  brandUrl,
  makerUrls,
  nameKey,
  officialDomains,
  product,
}: {
  brandName: string;
  brandUrl: string | null;
  makerUrls: readonly string[];
  nameKey: string;
  officialDomains: readonly string[];
  product: InspectedPage;
}): Promise<{ candidates: SiteCandidate[]; pages: InspectedPage[]; refused: string[] }> {
  const searched = brandUrl ? toRegistrableDomain(brandUrl) : null;
  const searchedHome = searched ? await inspectBrandHome({ brandUrl, domain: searched }) : null;
  const movedTo = searchedHome && "movedTo" in searchedHome ? searchedHome.movedTo : null;

  const domains = listBrandDomains({
    brandName,
    makerUrls,
    movedTo,
    officialDomains,
    product,
    searched,
  });

  const homes = await Promise.all(
    domains.map((domain) =>
      domain === searched ? Promise.resolve(searchedHome) : inspectBrandHome({ brandUrl, domain }),
    ),
  );

  const brands = homes.flatMap((home) => (home && "home" in home ? [home] : []));

  const inspected = await Promise.all(
    brands.map(async (brand) => {
      const urls =
        brand.home && brand.domain !== product.domain
          ? pickReachablePages({ brandUrl, home: brand.home, makerUrls, nameKey, product })
          : [];

      const fetched = await inspectAll(urls);
      const reached = fetched.flatMap((result) => result.page ?? []);
      return { brand, reached };
    }),
  );

  return {
    candidates: inspected.flatMap(({ brand, reached }) => {
      const proofs = proveTie({ brand, nameKey, product, reached });

      return proofs.length > 0
        ? [
            {
              brand: toJudgedBrand(brand),
              brandHome: brand.home?.url ?? null,
              proofs,
              sites: toSites({ brand, product }),
            },
          ]
        : [];
    }),
    pages: [product, ...inspected.flatMap(({ reached }) => reached)],
    refused: brands.flatMap((brand) => (brand.home ? [] : [toHost(brand.url)])),
  };
}

/** Candidates up to the first that needs no judgment, since a later one is never chosen. */
function untilProven(candidates: readonly SiteCandidate[]): SiteCandidate[] {
  const proven = candidates.findIndex((candidate) =>
    candidate.proofs.some((proof) => proof.length === 0),
  );

  return proven === -1 ? [...candidates] : candidates.slice(0, proven + 1);
}

/**
 * Brand identity is the domain of a page the server fetched, never a model's word: the brand-page
 * judgment only says what a brand's page is. Product candidates are tried in order (the product page
 * search found, then the maker pages); a page that refuses us or is an empty shell is skipped and
 * its host listed for a search on the maker's other sites.
 */
export async function inspectProductSites({
  brandName,
  brandUrl,
  makerUrls = [],
  officialDomains = [],
  productName,
  productUrls,
}: {
  /** Search's hint for the brand's name, which only adds a linked domain named after it to try. */
  brandName: string;
  brandUrl: string | null;
  makerUrls?: readonly string[];
  officialDomains?: readonly string[];
  productName: string;
  productUrls: readonly string[];
}): Promise<SiteInspection> {
  // Maker pages stand in for the product's page only when it doesn't answer: a page about the product
  // on another of the maker's sites isn't its site when its own site reads fine.
  const own = await inspectAll(productUrls);
  const answered = own.some((result) => isReadable(result.page));
  const fetched = answered ? own : [...own, ...(await inspectAll(makerUrls))];
  throwIfOnlyTransient(fetched);

  const nameKey = toNameKey(productName);
  const products = fetched.flatMap((result) => (isReadable(result.page) ? [result.page] : []));

  const results = await Promise.all(
    products.map((product) =>
      inspectCandidate({ brandName, brandUrl, makerUrls, nameKey, officialDomains, product }),
    ),
  );

  const candidates = untilProven(results.flatMap((result) => result.candidates));
  const pages = new Map(results.flatMap((result) => result.pages).map((page) => [page.url, page]));

  const needed = candidates.flatMap((candidate) =>
    candidate.proofs.flat().flatMap((need) => {
      const page = pages.get(need.url);
      return page ? [{ brand: candidate.brand, page: toJudgedPage(page) }] : [];
    }),
  );

  // A host that refused us is named whole; a page that answered with no text, alone.
  const unreachable = fetched.flatMap((result) => {
    if (isReadable(result.page)) {
      return [];
    }

    return [result.error ? toHost(result.url) : result.url];
  });

  return {
    candidates,
    pages: [
      ...new Map(
        needed.map((item) => [toPageKindKey({ brand: item.brand, url: item.page.url }), item]),
      ).values(),
    ],
    unreachable: [...new Set([...unreachable, ...results.flatMap((result) => result.refused)])],
  };
}

/**
 * A docs or releases page on the brand's own domain, other than the product page, can be a forum
 * post or a user's page there, so it's stored only when the brand-page judgment finds it's the
 * brand's own page about the product. A repository's releases are scoped by `isPublishedAt`.
 */
export function needsOwnerJudgment({ sites, url }: { sites: ProductSites; url: string }): boolean {
  return (
    toRegistrableDomain(url) === sites.brand.domain &&
    !isDomainHome(url) &&
    !isSamePage(url, sites.product.url)
  );
}

/**
 * A saved product's sites: its brand's and product's domains, and its stored pages as the addresses
 * research verified, so a later page under one (a release under its releases page) counts too.
 */
export async function loadProductSites({
  brand,
  product,
}: {
  brand: { domain: string | null; website: string | null };
  product: { id: string; website: string };
}): Promise<ProductSites | null> {
  const productDomain = toRegistrableDomain(product.website);

  if (!brand.domain || !brand.website || !productDomain) {
    return null;
  }

  const pageIds = await listProductPageIds({ id: product.id });

  const sources = await prisma.source.findMany({
    select: { url: true },
    where: { id: { in: pageIds } },
  });

  return {
    brand: { domain: brand.domain, evidence: null, iconUrl: null, url: brand.website },
    product: {
      domain: productDomain,
      imageUrl: null,
      links: sources.flatMap((source) => source.url ?? []),
      url: product.website,
    },
  };
}
