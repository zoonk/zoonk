import {
  type BrandPageKind,
  type JudgedBrand,
  type JudgedPage,
} from "@zoonk/ai/tasks/research/brand-page-kind";

export type ProductSites = {
  brand: {
    domain: string;
    /**
     * The brand's page that proved the product is its own (its product list, its page about the
     * product), read in place of a homepage that may say nothing about it; null when the tie needed
     * none.
     */
    evidence: string | null;
    iconUrl: string | null;
    url: string;
  };
  product: { domain: string; imageUrl: string | null; links: string[]; url: string };
};

/** A page the brand-page judgment must call `kind` for the tie to hold. */
export type Need = { kind: Exclude<BrandPageKind, "other">; url: string };

export type SiteCandidate = {
  brand: JudgedBrand;
  /** The brand homepage research read, or null when it refused us. */
  brandHome: string | null;
  /** Any one proves the tie; an empty proof needs no judgment. */
  proofs: Need[][];
  sites: ProductSites;
};

export type SiteInspection = {
  candidates: SiteCandidate[];
  /** Each page a proof needs judged, with the brand it's judged for. */
  pages: { brand: JudgedBrand; page: JudgedPage }[];
  /** Hosts that refused us and pages that showed no text, for a search on the maker's other sites. */
  unreachable: string[];
};

export function toPageKindKey({ brand, url }: { brand: JudgedBrand; url: string }): string {
  return `${brand.domain} ${url}`;
}

export type PageKinds = Record<string, BrandPageKind>;

/**
 * The first candidate one of whose proofs the brand-page judgments all agree with, with that proof's
 * brand-side page as its evidence.
 */
export function chooseProductSites({
  inspection,
  kinds,
}: {
  inspection: SiteInspection;
  kinds: PageKinds;
}): SiteCandidate | null {
  for (const candidate of inspection.candidates) {
    const proof = candidate.proofs.find((needs) =>
      needs.every(
        (need) => kinds[toPageKindKey({ brand: candidate.brand, url: need.url })] === need.kind,
      ),
    );

    if (proof) {
      const evidence = proof.find((need) => need.url !== candidate.sites.product.url)?.url ?? null;

      return {
        ...candidate,
        sites: { ...candidate.sites, brand: { ...candidate.sites.brand, evidence } },
      };
    }
  }

  return null;
}
