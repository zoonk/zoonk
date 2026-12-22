import { buildSourceIdentityKey } from "@zoonk/utils/identity-key";
import { readPathUnder } from "../../../library/products/site-addresses";

/** What a help page never is: a picture, a style, a download, a feed. */
const FILE = /\.(?!html?$|md$|mdx$|txt$|pdf$|php$|aspx?$)[a-z\d]{2,5}$/iu;
const LOCATION = /<loc>\s*(?:<!\[CDATA\[)?\s*(?<url>[^<\]]+?)\s*(?:\]\]>)?\s*<\/loc>/giu;
const SITEMAP_INDEX = /<sitemapindex[\s>]/iu;

const ENTITIES: Readonly<Record<string, string>> = {
  "&amp;": "&",
  "&apos;": "'",
  "&gt;": ">",
  "&lt;": "<",
  "&quot;": '"',
};

export type Sitemap = { kind: "index" | "pages"; urls: string[] };

/** https://www.sitemaps.org/protocol.html */
export function parseSitemap(xml: string): Sitemap {
  const urls = [...xml.matchAll(LOCATION)].flatMap(
    ({ groups }) =>
      groups?.url?.replaceAll(/&(?:amp|apos|gt|lt|quot);/gu, (entity) => ENTITIES[entity] ?? "") ??
      [],
  );

  return { kind: SITEMAP_INDEX.test(xml) ? "index" : "pages", urls };
}

export function toAddressKey(url: string): string {
  return buildSourceIdentityKey({ contentHash: null, url });
}

/** Whether `url` is a page of the site or section at `base`. */
export function isPageOf({ base, url }: { base: string; url: string }): boolean {
  return (
    URL.canParse(url) && readPathUnder({ base, url }) !== null && !FILE.test(new URL(url).pathname)
  );
}

/** A link with a query is the same page sorted, filtered or searched. */
export function isLinkedPageOf({ base, url }: { base: string; url: string }): boolean {
  return isPageOf({ base, url }) && !new URL(url).search;
}

/** `found` once each, without what `known` has, in the order they were listed. */
export function listNewAddresses({
  found,
  known,
}: {
  found: readonly string[];
  known: readonly string[];
}): string[] {
  const seen = new Set(known.map((url) => toAddressKey(url)));

  return found.filter((url) => {
    const key = toAddressKey(url);
    const isNew = !seen.has(key);
    seen.add(key);
    return isNew;
  });
}
