import { type BrandSiteKind } from "@zoonk/ai/tasks/brands/brand-site-kind";

/**
 * - `make`: anyone may ask for the page.
 * - `ownerOnly`: a page nobody at the site asked for would speak in its name, so it waits for proof
 *   that the person runs the site.
 * - `askForSite`: the address isn't a site we can write from; the person gives another one.
 * - `refuse`: no page, claimed or not.
 */
type BrandPageDecision = "askForSite" | "make" | "ownerOnly" | "refuse";

const DECISIONS: Record<BrandSiteKind, BrandPageDecision> = {
  adult: "refuse",
  business: "make",
  deceptive: "refuse",
  government: "ownerOnly",
  nonprofit: "make",
  nothing: "askForSite",
  person: "ownerOnly",
  profile: "askForSite",
  restricted: "refuse",
};

export function decideBrandPage(kind: BrandSiteKind): BrandPageDecision {
  return DECISIONS[kind];
}
