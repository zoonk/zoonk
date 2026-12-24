import "server-only";
import { cacheTag } from "next/cache";
import { siteTag } from "../../cache/tags";
import { getBrandActor } from "../_utils/brand-actor";
import { getRequestSite } from "../sites/get-site";
import { suggestAddress } from "./address";
import { checkPickedAddress } from "./check-picked-address";

/**
 * Whether the company whose site this is can have the address someone types on it: while the page is
 * nobody's, for whoever may see it, and then for its owners.
 */
export async function checkSiteAddress(slug: string) {
  const site = await getRequestSite();

  if (!site?.website || site.custom) {
    return "refused" as const;
  }

  const { claimed, name, organizationId, website } = site;
  const actor = claimed ? await getBrandActor({ role: "owner" }) : null;

  if (actor && actor.status !== "ready") {
    return "refused" as const;
  }

  return checkPickedAddress({ owner: { domain: website, name, organizationId }, slug });
}

/** The address to start a claim with on this site. Whoever takes over a page someone runs keeps its own. */
export async function suggestSiteAddress(asked: string | null): Promise<string | null> {
  "use cache: private";

  const site = await getRequestSite();

  if (!site?.website || site.claimed) {
    return site?.slug ?? null;
  }

  const { name, organizationId, slug, website } = site;
  cacheTag(siteTag(organizationId));
  return suggestAddress({ asked, domain: website, name, organizationId, slug });
}
