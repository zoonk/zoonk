import "server-only";
import { searchBrandSite } from "@zoonk/ai/tasks/brands/search-brand-site";
import { safeAsync } from "@zoonk/utils/error";
import { type PageTags } from "../../library/products/page-tags";
import { toRegistrableDomain } from "../../library/products/registrable-domain";
import { decodePage } from "../../library/sources/decode-page";
import { type FetchedDocument, fetchDocument } from "../../library/sources/fetch-document";
import { readPageLinks } from "../../library/sources/read-page";
import { type ResearchAnalytics } from "../../library/sources/research-analytics";
import { findSiteAccounts } from "../words/site-accounts";
import { pickLinkedSites } from "./pick-linked-sites";
import { pickSiteLinks } from "./pick-site-links";

const PAGE_BYTES = 2_000_000;
const HOME_DEADLINE_MS = 6000;
/** Someone is waiting, so a slow page is left out rather than waited for. */
const LINKED_DEADLINE_MS = 4000;
const LINKED_PAGES = 4;
const MAX_HOME_CHARACTERS = 14_000;
const MAX_LINKED_CHARACTERS = 6000;
/** Less than this and nobody could say what the company offers. */
const MIN_CHARACTERS = 300;

const LINK = /!?\[(?<text>[^\]]*)\]\([^)]*\)/gu;
const TAG = /<\/?[a-z][^>]*>/giu;
const FRONT_MATTER = /^---\n[\s\S]*?\n---\n/u;

type SitePage = { tags: PageTags; text: string; url: string };

export type BrandSite = {
  /** What its home page says of itself in one line. */
  description?: string | null;
  /** The registrable domain the home page's fetch ended at. */
  domain: string;
  /** Its own accounts on social networks. Null when its home page itself wasn't read. */
  links: string[] | null;
  /** The company's own help center and shop, when the home page links to them. */
  linked: string[];
  /** What the pages say, as one text the tasks read and the claims are checked against. */
  pages: string;
  siteName: string | null;
  url: string;
};

export type BrandSiteReading =
  | { site: BrandSite; status: "read" }
  /** The site answered but shows too little text, such as a page its scripts draw. */
  | { site: BrandSite; status: "thin" }
  | { domain: string | null; reason: string; status: "unreachable" };

/**
 * What a reader sees, each line once: a site repeats its menu on every page and its slogans for each
 * screen size, which costs tokens and hides the rest.
 */
function readLines(texts: readonly { limit: number; text: string }[]): string[] {
  const seen = new Set<string>();

  return texts.map(({ limit, text }) =>
    text
      .replace(FRONT_MATTER, "")
      .replaceAll(LINK, "$<text>")
      .replaceAll(TAG, " ")
      .split("\n")
      .map((line) => line.trim())
      .filter((line) => {
        const isNew = line !== "" && !seen.has(line);
        seen.add(line);
        return isNew;
      })
      .join("\n")
      .slice(0, limit),
  );
}

async function toSitePage(document: FetchedDocument): Promise<SitePage | null> {
  if (!document.contentType.includes("html")) {
    return null;
  }

  const { readPageTags } = await import("../../library/products/page-tags");

  const html = decodePage({ bytes: document.bytes, charset: document.charset, isHtml: true });
  const reading = await readPageLinks(document);

  return {
    tags: readPageTags({ html, url: document.url }),
    text: reading.kind === "page" ? reading.text : "",
    url: document.url,
  };
}

/** Another page of the site; null when it doesn't answer in time or left the site. */
async function readLinked({
  domain,
  url,
}: {
  domain: string;
  url: string;
}): Promise<SitePage | null> {
  // oxlint-disable-next-line zoonk/no-silent-catch -- The home page is enough for a page; a linked one that fails only leaves it out.
  const { data: document } = await safeAsync(() =>
    fetchDocument(url, { deadlineMs: LINKED_DEADLINE_MS, maxBytes: PAGE_BYTES }),
  );

  return document && toRegistrableDomain(document.url) === domain ? toSitePage(document) : null;
}

function describePage({ tags, text, url }: SitePage): string {
  const { description, title } = tags.heading;
  return [`# ${url}`, title, description, text].filter(Boolean).join("\n");
}

function toSiteUrl(address: string): string {
  const trimmed = address.trim();
  return /^https?:\/\//iu.test(trimmed) ? trimmed : `https://${trimmed}`;
}

/**
 * A company's home page and the first pages its menu links to, fetched as any web source is: public
 * addresses only, each redirect checked. What it says is a claim about the company, never about who
 * asked.
 */
export async function readBrandSite(address: string): Promise<BrandSiteReading> {
  const { data: document, error } = await safeAsync(() =>
    fetchDocument(toSiteUrl(address), { deadlineMs: HOME_DEADLINE_MS, maxBytes: PAGE_BYTES }),
  );

  if (error) {
    return {
      domain: toRegistrableDomain(toSiteUrl(address)),
      reason: error.message,
      status: "unreachable",
    };
  }

  const domain = toRegistrableDomain(document.url);
  const home = await toSitePage(document);

  if (!domain || !home) {
    return { domain, reason: `Not a website: ${document.url}`, status: "unreachable" };
  }

  const links = pickSiteLinks({ count: LINKED_PAGES, home: home.url, links: home.tags.links });
  const linked = await Promise.all(links.map((url) => readLinked({ domain, url })));
  const found = [home, ...linked.filter((page) => page !== null)];

  const texts = readLines(
    found.map(({ text }, index) => ({
      limit: index === 0 ? MAX_HOME_CHARACTERS : MAX_LINKED_CHARACTERS,
      text,
    })),
  );

  const site = {
    description: home.tags.heading.description || null,
    domain,
    linked: pickLinkedSites({ home: home.url, links: home.tags.links }),
    links: findSiteAccounts({ domain, tags: home.tags }),
    pages: found
      .map((page, index) => describePage({ ...page, text: texts[index] ?? "" }))
      .join("\n\n"),
    siteName: home.tags.siteName,
    url: home.url,
  };

  const length = texts.join("").length;
  return { site, status: length >= MIN_CHARACTERS ? "read" : "thin" };
}

/**
 * The same site through a search index, when it refuses our reader or only scripts draw it. Costs a
 * search, so the caller asks for it only then. Null when the index has too little of it.
 */
export async function searchForBrandSite({
  analytics,
  domain,
}: {
  analytics: ResearchAnalytics;
  domain: string;
}): Promise<BrandSite | null> {
  const { data } = await searchBrandSite({ analytics, domain });
  const own = data.pages.filter((page) => toRegistrableDomain(page.url) === domain);

  const texts = readLines(own.map(({ text }) => ({ limit: MAX_LINKED_CHARACTERS, text })));

  if (texts.join("").length < MIN_CHARACTERS) {
    return null;
  }

  return {
    domain,
    linked: [],
    links: null,
    pages: own
      .map((page, index) => [`# ${page.url}`, page.title, texts[index]].filter(Boolean).join("\n"))
      .join("\n\n"),
    siteName: null,
    url: `https://${domain}/`,
  };
}
