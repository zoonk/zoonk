import "server-only";
import { safeAsync } from "@zoonk/utils/error";
import { fetchDocument } from "../../library/sources/fetch-document";
import { type Robots, isAllowed, parseRobots } from "./_utils/robots";
import { isPageOf, listNewAddresses, parseSitemap } from "./_utils/site-addresses";

const DEADLINE_MS = 15_000;
const ROBOTS_BYTES = 500_000;
const SITEMAP_BYTES = 20_000_000;
/** A site splits its map by language or section; past this many it's a shop's catalog. */
const MAX_SITEMAPS = 40;
/** Enough to say how big a bigger site is. */
const MAX_LISTED = 20_000;
const GZIP_START = Buffer.from("1f8b", "hex");

async function fetchText({
  maxBytes,
  url,
}: {
  maxBytes: number;
  url: string;
}): Promise<string | null> {
  // oxlint-disable-next-line zoonk/no-silent-catch -- A site without the file is read by its links.
  const { data } = await safeAsync(() => fetchDocument(url, { deadlineMs: DEADLINE_MS, maxBytes }));

  if (!data) {
    return null;
  }

  if (!GZIP_START.equals(data.bytes.subarray(0, GZIP_START.length))) {
    return new TextDecoder().decode(data.bytes);
  }

  const { gunzipSync } = await import("node:zlib");

  // oxlint-disable-next-line zoonk/no-silent-catch -- A broken map is a site without one.
  const { data: unzipped } = await safeAsync(async () =>
    gunzipSync(data.bytes, { maxOutputLength: maxBytes }),
  );

  return unzipped ? new TextDecoder().decode(unzipped) : null;
}

/** The pages under `base`, one map at a time until there are enough. */
async function readSitemaps({
  asked,
  base,
}: {
  asked: readonly string[];
  base: string;
}): Promise<string[]> {
  const queue = listNewAddresses({ found: asked, known: [] });
  const pages: string[] = [];

  for (let index = 0; index < queue.length && index < MAX_SITEMAPS; index += 1) {
    // oxlint-disable-next-line no-await-in-loop -- The next map is read only when more pages are wanted.
    const text = await fetchText({ maxBytes: SITEMAP_BYTES, url: queue[index] ?? "" });
    const map = parseSitemap(text ?? "");

    if (map.kind === "index") {
      queue.push(...listNewAddresses({ found: map.urls.slice(0, MAX_SITEMAPS), known: queue }));
    } else {
      pages.push(...map.urls.filter((url) => isPageOf({ base, url })).slice(0, MAX_LISTED));
    }

    if (pages.length >= MAX_LISTED) {
      break;
    }
  }

  return pages.slice(0, MAX_LISTED);
}

/**
 * Help centers move, and the old address sends readers to the new one, often to its first article.
 * An address that only opens on one of its own pages hasn't moved.
 */
async function findMovedAddress(address: string): Promise<string> {
  // oxlint-disable-next-line zoonk/no-silent-catch -- The reading of the page itself says why it doesn't answer.
  const { data } = await safeAsync(() => fetchDocument(address, { deadlineMs: DEADLINE_MS }));

  if (!data || isPageOf({ base: address, url: data.url })) {
    return address;
  }

  const [section = "", article] = new URL(data.url).pathname.split("/").filter(Boolean);
  return article ? new URL(`/${section}`, data.url).toString() : data.url;
}

export type SitePages = {
  /** The address the pages are under, after any move. */
  base: string;
  /** What the site asks readers to stay out of. */
  rules: Robots["rules"];
  /** Its pages as its own map lists them, the address itself first. */
  urls: string[];
};

/**
 * The pages of a site, or of its section at `base`, that its sitemaps list. A site without one is
 * read from the address and the links it leads to.
 */
export async function listSitePages(address: string): Promise<SitePages> {
  const base = await findMovedAddress(address);
  const { origin } = new URL(base);
  const text = await fetchText({ maxBytes: ROBOTS_BYTES, url: `${origin}/robots.txt` });
  const robots = parseRobots(text ?? "");

  const listed = await readSitemaps({
    asked: [
      ...robots.sitemaps.filter((url) => URL.canParse(url)),
      new URL("sitemap.xml", base.endsWith("/") ? base : `${base}/`).toString(),
      `${origin}/sitemap.xml`,
    ],
    base,
  });

  const urls = listNewAddresses({ found: [base, ...listed], known: [] }).filter((url) =>
    isAllowed({ rules: robots.rules, url }),
  );

  return { base, rules: robots.rules, urls };
}
