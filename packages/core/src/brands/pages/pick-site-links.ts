import { type PageTags } from "../../library/products/page-tags";
import { isSamePage, toPath } from "../../library/products/site-addresses";

/** Pages that say nothing about what a company offers, by a word of their address. */
const ELSEWHERE =
  /(?:^|[/_.-])(?:account|auth|blog|career|careers|cart|changelog|checkout|contact|cookie|cookies|downloads?|events?|imprint|impressum|investors?|jobs?|legal|login|log-in|news|newsroom|podcast|press|privacy|register|search|security|sign-?in|sign-?up|status|support|terms|wp-admin|wp-login)(?:$|[/_.-])/iu;

const FILE = /\.(?!html?$|php$|aspx?$)[a-z\d]{2,5}$/iu;
const MAX_DEPTH = 3;

function hostOf(url: string): string {
  return new URL(url).hostname.replace(/^www\./u, "");
}

function readDepth(url: string): number {
  return toPath(url).split("/").filter(Boolean).length;
}

function isOffer({ home, url }: { home: string; url: string }): boolean {
  const path = toPath(url);
  const depth = readDepth(url);

  return (
    hostOf(url) === hostOf(home) &&
    !isSamePage(url, home) &&
    depth > 0 &&
    depth <= MAX_DEPTH &&
    !ELSEWHERE.test(path) &&
    !FILE.test(path)
  );
}

/**
 * The home page's first links to its own pages, in the order the owner lists them, since a menu
 * opens with what the site offers. One page for each address, whatever its query.
 */
export function pickSiteLinks({
  count,
  home,
  links,
}: {
  count: number;
  home: string;
  links: PageTags["links"];
}): string[] {
  const offers = links.filter((url) => isOffer({ home, url }));

  return offers
    .filter((url, index) => offers.findIndex((other) => isSamePage(other, url)) === index)
    .slice(0, count);
}
