import "server-only";
import { prisma } from "@zoonk/db";
import { decodePage } from "../sources/decode-page";
import { fetchDocument } from "../sources/fetch-document";
import { type PageTags } from "./page-tags";
import { toNameKey } from "./product-keys";
import { listProductPageIds } from "./product-pages";
import { toRegistrableDomain } from "./registrable-domain";

type InspectedPage = { domain: string; tags: PageTags; url: string };

export type ProductSites = {
  brand: { domain: string; iconUrl: string | null; url: string };
  product: { domain: string; imageUrl: string | null; links: string[]; url: string };
};

const TRAILING_SLASHES = /\/+$/u;
const WWW = /^www\./u;
/** What a code host's maker publishes, on GitHub's and GitLab's paths alike. */
const RELEASES_PATH = /^(?:\/-)?\/(?:releases|tags)(?:\/|$)/u;
const RELEASES_PAGE = /\/(?:releases|tags)$/u;
/** Where anyone may write on a code host, even when the product page links straight to it. */
const COLLABORATION_PATH = /\/(?:issues|discussions|pulls?|merge_requests|wikis?)(?:\/|$)/u;

function toPath(url: string): string {
  return new URL(url).pathname.replace(TRAILING_SLASHES, "");
}

function toHost(url: string): string {
  return new URL(url).hostname.replace(WWW, "");
}

/** The path after `base`'s on the same host ("" for `base` itself); null when `url` isn't under it. */
function readPathUnder({ base, url }: { base: string; url: string }): string | null {
  const [basePath, path] = [toPath(base), toPath(url)];

  if (toHost(base) !== toHost(url)) {
    return null;
  }

  return path === basePath || path.startsWith(`${basePath}/`) ? path.slice(basePath.length) : null;
}

/**
 * A homepage's site is its whole registrable domain. A page with a path, such as a repository on a
 * code host, speaks only for itself and the pages under it: the rest of that host is other people's.
 */
function isOnProductSite({ productUrl, url }: { productUrl: string; url: string }): boolean {
  return toPath(productUrl) === ""
    ? toRegistrableDomain(url) === toRegistrableDomain(productUrl)
    : readPathUnder({ base: productUrl, url }) !== null;
}

function linksToDomain({ domain, page }: { domain: string; page: InspectedPage }): boolean {
  return page.tags.links.some((link) => toRegistrableDomain(link) === domain);
}

function linksToProduct({ page, product }: { page: InspectedPage; product: InspectedPage }) {
  return page.tags.links.some((link) => isOnProductSite({ productUrl: product.url, url: link }));
}

/** Enough for a homepage's menu entry, a footer link and the page the product links back to. */
const MAX_VOUCHING_PAGES = 3;

function isSamePage(a: string, b: string): boolean {
  return toHost(a) === toHost(b) && toPath(a) === toPath(b);
}

/**
 * The brand links to the product's site from its homepage, or from one of its own pages one hop
 * away that the product links to or whose address carries the product's name, as many brands do.
 */
async function vouchesFor({
  brand,
  product,
  productName,
}: {
  brand: InspectedPage;
  product: InspectedPage;
  productName: string;
}): Promise<boolean> {
  if (linksToProduct({ page: brand, product })) {
    return true;
  }

  const nameKey = toNameKey(productName);

  const ownPages = brand.tags.links.filter(
    (link) => !isSamePage(link, brand.url) && toRegistrableDomain(link) === brand.domain,
  );

  const linkedBack = ownPages.filter((link) =>
    product.tags.links.some((productLink) => isSamePage(productLink, link)),
  );

  const named = ownPages.filter(
    (link) => nameKey !== "" && toNameKey(new URL(link).pathname).includes(nameKey),
  );

  const pages = [...new Set([...linkedBack, ...named])].slice(0, MAX_VOUCHING_PAGES);

  // oxlint-disable-next-line zoonk/no-silent-catch -- A brand's page that doesn't answer just isn't evidence that it links to the product.
  const visited = await Promise.allSettled(pages.map((url) => inspectPage(url)));

  return visited.some(
    (result) =>
      result.status === "fulfilled" &&
      result.value?.domain === brand.domain &&
      linksToProduct({ page: result.value, product }),
  );
}

/**
 * Decision 4: one registrable domain, or each site links to the other. A product page linking to a
 * brand alone would let any third-party page claim the brand.
 */
async function isProductOfBrand({
  brand,
  product,
  productName,
}: {
  brand: InspectedPage;
  product: InspectedPage;
  productName: string;
}): Promise<boolean> {
  return (
    brand.domain === product.domain ||
    (linksToDomain({ domain: brand.domain, page: product }) &&
      (await vouchesFor({ brand, product, productName })))
  );
}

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
      (toPath(product.url) === "" && domain === product.domain) ||
      [product.url, ...product.links].some((link) => isPublishedAt({ link, url })))
  );
}

async function inspectPage(url: string): Promise<InspectedPage | null> {
  const fetched = await fetchDocument(url);
  const domain = toRegistrableDomain(fetched.url);

  if (!domain || !fetched.contentType.includes("html")) {
    return null;
  }

  const { readPageTags } = await import("./page-tags");

  return {
    domain,
    tags: readPageTags({
      html: decodePage({ bytes: fetched.bytes, charset: fetched.charset, isHtml: true }),
      url: fetched.url,
    }),
    url: fetched.url,
  };
}

/**
 * A brand is a site, named by its homepage: a root that redirects to another domain's root is a
 * brand that moved there, and a redirect to a page with a path on another domain names none. A
 * homepage at a path ("/en-us/home") counts when its site's root redirects to it; any other page
 * with a path, such as an organization on a code host, names no brand. With no brand page found, a
 * product site at its own domain's root is its maker's site, and a product on a subdomain
 * ("developer.lumen.example") belongs to its domain's homepage, but a product under a path on a host
 * of its own has no brand.
 */
async function inspectBrand({
  brandUrl,
  product,
}: {
  brandUrl: string | null;
  product: InspectedPage;
}): Promise<InspectedPage | null> {
  if (!brandUrl && toHost(product.url) === product.domain) {
    return toPath(product.url) === "" ? product : null;
  }

  const home = brandUrl ?? `https://${product.domain}/`;
  const brand = await inspectPage(new URL("/", home).href);

  if (!brand) {
    return null;
  }

  const isHome =
    toPath(home) === ""
      ? brand.domain === toRegistrableDomain(home) || toPath(brand.url) === ""
      : isSamePage(brand.url, home);

  return isHome ? brand : null;
}

/**
 * Brand identity is the domain of the homepage the server fetched, never a model's word. Null when a
 * page isn't HTML on a registrable domain or the sites aren't tied.
 */
export async function inspectProductSites({
  brandUrl,
  productName,
  productUrl,
}: {
  brandUrl: string | null;
  /** A search hint, only choosing which brand pages to read for a link to the product. */
  productName: string;
  productUrl: string;
}): Promise<ProductSites | null> {
  const product = await inspectPage(productUrl);
  const brand = product && (await inspectBrand({ brandUrl, product }));

  if (!product || !brand || !(await isProductOfBrand({ brand, product, productName }))) {
    return null;
  }

  return {
    brand: { domain: brand.domain, iconUrl: brand.tags.iconUrl, url: brand.url },
    product: {
      domain: product.domain,
      imageUrl: product.tags.imageUrl,
      links: product.tags.links,
      url: product.url,
    },
  };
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
    brand: { domain: brand.domain, iconUrl: null, url: brand.website },
    product: {
      domain: productDomain,
      imageUrl: null,
      links: sources.flatMap((source) => source.url ?? []),
      url: product.website,
    },
  };
}
