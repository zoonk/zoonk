import "server-only";
import { type JudgedBrand } from "@zoonk/ai/tasks/research/brand-page-kind";
import { getDomainWithoutSuffix } from "tldts";
import {
  type InspectedPage,
  inspectPage,
  linksToDomain,
  linksToProduct,
  namesProduct,
} from "./inspected-page";
import { toNameKey } from "./product-keys";
import { type Need, type ProductSites } from "./product-proofs";
import { toRegistrableDomain } from "./registrable-domain";
import { isDomainHome, isSamePage } from "./site-addresses";

/** Brand pages one link from its homepage read for the product: a catalog, its page about it. */
const MAX_REACHED_PAGES = 6;
const PATH_WORD = /[\p{L}\p{N}]{3,}/gu;
/** A homepage linking no more pages than this has all of them read. */
const MAX_SMALL_HOME_LINKS = 15;
/** Brands tried for one product page; each costs a homepage and the pages it reaches. */
const MAX_BRAND_DOMAINS = 4;

export type BrandHome = {
  domain: string;
  /** Null when the homepage refused us: no redirect seen, so the domain still names the brand. */
  home: InspectedPage | null;
  url: string;
};

/** A root that redirects to another domain names no brand; it says where the brand moved. */
export type MovedBrand = { movedTo: string };

/**
 * A brand is a registrable domain whose root, when it answers, stays on it. A root that redirects to
 * another domain (a moved or parked domain) names no brand: the domain it lands on is judged as a
 * brand of its own, with no evidence from the redirect.
 */
export async function inspectBrandHome({
  brandUrl,
  domain,
}: {
  brandUrl: string | null;
  domain: string;
}): Promise<BrandHome | MovedBrand | null> {
  // The registrable domain's own root, never a subdomain's: a tenant's site on a host isn't the
  // host's homepage.
  const host = brandUrl ? new URL(brandUrl).hostname : "";
  const root = host === `www.${domain}` ? `https://${host}/` : `https://${domain}/`;

  // oxlint-disable-next-line zoonk/no-silent-catch -- A homepage that refuses us is only missing evidence; the product's own pages still prove it.
  const [result] = await Promise.allSettled([inspectPage(root)]);

  if (result.status === "rejected") {
    return { domain, home: null, url: root };
  }

  const home = result.value;

  if (!home) {
    return null;
  }

  return home.domain === domain ? { domain, home, url: home.url } : { movedTo: home.domain };
}

function toPathWords(url: string): string[] {
  return new URL(url).pathname.toLowerCase().match(PATH_WORD) ?? [];
}

/** A maker page's words: its path's and its host's ("about" for about.google/products). */
function toMakerWords(url: string): string[] {
  const host = new URL(url).hostname.toLowerCase().replace(/^www\./u, "");
  return [...toPathWords(url), ...(host.match(PATH_WORD) ?? [])];
}

/**
 * Pages the brand's homepage links that may vouch for the product: a maker page search found, one
 * whose address carries the product's name, one the product's site also links, or one sharing a
 * path word with a maker page (google.com's "about/products" link landing on its catalog).
 */
export function pickReachablePages({
  brandUrl,
  home,
  makerUrls,
  nameKey,
  product,
}: {
  /** The brand address search found, whose words count like a maker page's (about.google). */
  brandUrl: string | null;
  home: InspectedPage;
  makerUrls: readonly string[];
  nameKey: string;
  product: InspectedPage;
}): string[] {
  const makerWords = new Set(
    [...makerUrls, ...(brandUrl ? [brandUrl] : [])].flatMap((url) => toMakerWords(url)),
  );

  const links = home.tags.links.filter((link) => !isSamePage(link, home.url));
  const onBrand = links.filter((link) => toRegistrableDomain(link) === home.domain);

  const ranked = [
    ...links.filter((link) => makerUrls.some((maker) => isSamePage(link, maker))),
    ...onBrand.filter(
      (link) => nameKey !== "" && toNameKey(new URL(link).pathname).includes(nameKey),
    ),
    ...onBrand.filter((link) => product.tags.links.some((linked) => isSamePage(link, linked))),
    ...links.filter((link) => toPathWords(link).some((word) => makerWords.has(word))),
  ];

  // A homepage with only a handful of links (a search engine's) is read whole: guessing which one
  // leads to the brand's product list costs more misses than fetching them.
  const unique = [...new Set(links)];

  return unique.length <= MAX_SMALL_HOME_LINKS
    ? [...new Set([...ranked, ...unique])]
    : [...new Set(ranked)].slice(0, MAX_REACHED_PAGES);
}

/**
 * Decision 4, every way a brand proves a product is its own:
 * - On its own registrable domain: the product is the domain's homepage (a single-product maker),
 *   or the brand-page judgment finds the page is the brand's own page about the product. A code
 *   host's repository, a marketplace listing or a forum post on the domain is not.
 * - On another domain: the product links the brand's domain, and the brand vouches from its side:
 *   a page its homepage reaches is the brand's own list of its products linking the product's site
 *   under the product's name (Google's products page), or the brand's homepage or its own page about
 *   the product (Vercel's Next.js page) reaches it while the product's page reads as the brand's own
 *   page about its own product. A link alone can be a partner's, and a product page linking a brand
 *   alone would let any third party claim it.
 */
export function proveTie({
  brand,
  nameKey,
  product,
  reached,
}: {
  brand: BrandHome;
  nameKey: string;
  product: InspectedPage;
  reached: readonly InspectedPage[];
}): Need[][] {
  if (product.domain === brand.domain) {
    const isHome =
      isDomainHome(product.url) || (brand.home && isSamePage(brand.home.url, product.url));

    return isHome ? [[]] : [[{ kind: "makesThisProduct", url: product.url }]];
  }

  if (!brand.home || !linksToDomain({ domain: brand.domain, page: product })) {
    return [];
  }

  // A link alone can be a partner's or a customer's, so the product's own page must also read as the
  // brand's page about its own product, unless the brand's own list of its products names it.
  const ownPage: Need = { kind: "makesThisProduct", url: product.url };

  if (linksToProduct({ page: brand.home, product })) {
    return [[ownPage]];
  }

  const listing = reached.filter((page) => namesProduct({ nameKey, page, product }));

  const about = reached.filter(
    (page) => linksToProduct({ page, product }) || carriesName({ nameKey, page }),
  );

  // The brand's page about the product binds the product's site when it links it; otherwise a brand
  // page must name the site, or a copycat could pair the brand's real page with its own.
  const aboutProofs = about.flatMap((page): Need[][] => {
    const statement: Need = { kind: "makesThisProduct", url: page.url };

    if (linksToProduct({ page, product })) {
      return [[statement]];
    }

    return listing.length > 0 ? [[statement, ownPage]] : [];
  });

  return [
    ...listing.map((page): Need[] => [{ kind: "ownProducts", url: page.url }]),
    ...aboutProofs,
  ];
}

function carriesName({ nameKey, page }: { nameKey: string; page: InspectedPage }): boolean {
  const words = `${new URL(page.url).pathname} ${page.tags.heading.title}`;
  return nameKey !== "" && toNameKey(words).includes(nameKey);
}

export function toJudgedBrand(brand: BrandHome): JudgedBrand {
  return {
    domain: brand.domain,
    title: brand.home?.tags.heading.title ?? "",
    topHeading: brand.home?.tags.heading.topHeading ?? "",
  };
}

export function toSites({
  brand,
  product,
}: {
  brand: BrandHome;
  product: InspectedPage;
}): ProductSites {
  return {
    brand: {
      domain: brand.domain,
      evidence: null,
      iconUrl: brand.home?.tags.iconUrl ?? null,
      url: brand.url,
    },
    product: {
      domain: product.domain,
      imageUrl: product.tags.imageUrl,
      links: product.tags.links,
      url: product.url,
    },
  };
}

/**
 * The brands a product page may belong to, in the order tried: a domain it links that carries the
 * brand's name (google.com for Google), search's, the domains it links that research named, and last
 * its own. Its own counts when search named
 * no other brand, when the page sits at a path there (a maker's regional or developer site, judged as
 * its own page), or when search's brand moved to it; a product's own site never becomes its own brand
 * just because the brand search named didn't prove it. Each is only a candidate: a tie needs proof.
 */
export function listBrandDomains({
  brandName,
  makerUrls,
  movedTo,
  officialDomains,
  product,
  searched,
}: {
  brandName: string;
  makerUrls: readonly string[];
  movedTo: string | null;
  officialDomains: readonly string[];
  product: InspectedPage;
  searched: string | null;
}): string[] {
  const brandKey = toNameKey(brandName);

  const named = new Set(
    [...officialDomains, ...makerUrls].flatMap((value) => toRegistrableDomain(value) ?? []),
  );

  const linked = product.tags.links.flatMap((link) => {
    const domain = toRegistrableDomain(link);
    return domain && domain !== product.domain ? [domain] : [];
  });

  const ownCounts =
    !searched ||
    searched === product.domain ||
    movedTo === product.domain ||
    !isDomainHome(product.url);

  const own = ownCounts ? [product.domain] : [];
  const tried = [...(searched ? [searched] : []), ...own, ...linked];

  const isBrandNamed = (domain: string) =>
    brandKey !== "" && toNameKey(getDomainWithoutSuffix(domain) ?? "") === brandKey;

  // A domain named after the brand comes first (Google's products share google.com, not whichever
  // Google site search found), search's before the product's own and a linked regional site; a
  // product's own site is its brand last, when no maker it names proves it (Flutter is Google's).
  return [
    ...new Set([
      ...tried.filter((domain) => isBrandNamed(domain)),
      ...(searched ? [searched] : []),
      ...linked.filter((domain) => named.has(domain)),
      ...own,
    ]),
  ].slice(0, MAX_BRAND_DOMAINS);
}
