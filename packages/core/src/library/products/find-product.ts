import "server-only";
import { type Filter, type ProductRelease, and, prisma, related } from "@zoonk/db";
import { MS_PER_DAY } from "@zoonk/utils/date";
import { whereProductNamed } from "./named-product";
import { toNameKey, toVersionKey } from "./product-keys";
import { toRegistrableDomain } from "./registrable-domain";
import { isDomainHome } from "./site-addresses";

const FRESH_RELEASES_DAYS = 7;

export type ProductHints = {
  name: string;
  officialDomains: readonly string[];
  release: string | null;
};

async function loadCandidates(where: Filter<"Product">) {
  const products = await prisma.orm.public.Product.where(where)
    .include("organization")
    .include("releases")
    .include("releasesSource", (source) => source.select("contentHash", "fetchedAt"))
    .all();

  return products.map((product) => ({ ...product, organization: related(product.organization) }));
}

type Candidate = Awaited<ReturnType<typeof loadCandidates>>[number];

type FoundProduct = {
  /** A releases page fetched within the last week whose saved releases were read from it. */
  isFresh: boolean;
  /** Null when the hints name no release or it isn't stored yet. */
  namedRelease: ProductRelease | null;
  product: Candidate;
};

function isNamedBrand({
  candidate,
  hints,
}: {
  candidate: Candidate;
  hints: ProductHints;
}): boolean {
  const domains = new Set(
    hints.officialDomains.flatMap((officialDomain) => toRegistrableDomain(officialDomain) ?? []),
  );

  return [candidate.organization.domain, toOwnSiteDomain(candidate.website)].some(
    (domain) => domain !== null && domains.has(domain),
  );
}

/**
 * A product's own site (nextjs.org for Vercel's Next.js) names it too; a page with a path or a
 * tenant's subdomain on a shared host never makes that host's domain the product's.
 */
function toOwnSiteDomain(website: string): string | null {
  return URL.canParse(website) && isDomainHome(website) ? toRegistrableDomain(website) : null;
}

function findNamedRelease({
  hint,
  product,
}: {
  hint: string;
  product: Candidate;
}): ProductRelease | null {
  const hintKey = toNameKey(hint);
  const byName = product.releases.find((release) => release.normalizedName === hintKey);

  const byVersion = product.releases.find(
    (release) =>
      release.version !== null &&
      (toVersionKey(release.version) === toVersionKey(hint) ||
        toNameKey(`${product.name} ${release.version}`) === hintKey),
  );

  return byName ?? byVersion ?? null;
}

function isFreshProduct({ now, product }: { now: Date; product: Candidate }): boolean {
  const source = product.releasesSource;

  if (!source) {
    return true;
  }

  const isRecent = now.getTime() - source.fetchedAt.getTime() < FRESH_RELEASES_DAYS * MS_PER_DAY;

  return isRecent && source.contentHash === product.releasesHash;
}

/**
 * Internal workflow bridge for research, which looks a product up from its plan's hints. A product
 * is found only by its brand's domain, since any site can claim a brand's name, and only when exactly
 * one matches, so a namesake under another brand is never linked.
 */
export async function findProduct({
  hints,
  now = new Date(),
}: {
  hints: ProductHints;
  now?: Date;
}): Promise<FoundProduct | null> {
  const nameKey = toNameKey(hints.name);

  if (!nameKey) {
    return null;
  }

  const isNamed = whereProductNamed(nameKey);

  const candidates = await loadCandidates((product, tools) =>
    and(product.archivedAt.isNull(), isNamed(product, tools)),
  );

  const matches = candidates.filter((candidate) => isNamedBrand({ candidate, hints }));
  const [product] = matches;

  if (!product || matches.length > 1) {
    return null;
  }

  return {
    isFresh: isFreshProduct({ now, product }),
    namedRelease: hints.release ? findNamedRelease({ hint: hints.release, product }) : null,
    product,
  };
}

/** Internal workflow bridge for the releases reading, which knows the product by its id. */
export async function findProductById({
  now = new Date(),
  productId,
}: {
  now?: Date;
  productId: string;
}): Promise<FoundProduct | null> {
  const [product] = await loadCandidates((row) => row.id.eq(productId));

  return product
    ? { isFresh: isFreshProduct({ now, product }), namedRelease: null, product }
    : null;
}
