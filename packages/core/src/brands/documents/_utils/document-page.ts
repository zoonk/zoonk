import "server-only";
import { type BrandDocumentProblem } from "@zoonk/db/enums";
import { safeAsync } from "@zoonk/utils/error";
import { readPathUnder, toPath } from "../../../library/products/site-addresses";
import { toArticleHtml } from "../../../library/sources/article-html";
import { decodePage } from "../../../library/sources/decode-page";
import {
  type FetchedDocument,
  fetchDocument,
  readFailedStatus,
} from "../../../library/sources/fetch-document";
import { hashDocument, parseDocument } from "../../../library/sources/parse-document";
import { PDF_CONTENT_TYPE } from "../../../library/sources/source-limits";
import { decodeRouteParam } from "../../../navigation/decode-route-param";
import { writeVideo } from "../../material/page-video";
import { findPageVideo } from "./find-page-video";
import { toPageMarkdown } from "./page-to-markdown";
import { isLinkedPageOf, isPageOf, listNewAddresses } from "./site-addresses";

const PAGE_DEADLINE_MS = 15_000;
const PAGE_BYTES = 5_000_000;
/** Less than this is a page only its scripts draw, or a list of links. */
const MIN_CHARACTERS = 120;
const MAX_TITLE_LENGTH = 300;
/** Far past any course's lessons. */
const MAX_LINKS = 200;
const FIELD_ADDRESS = /https?:\/\/[^\s"'<>)\]]+/gu;

const HTML = "text/html";
const READABLE_TYPES = new Set([HTML, PDF_CONTENT_TYPE, "text/markdown", "text/plain"]);
const FENCE = "---";
/** Past this the fence opens a page's first section, not its fields. */
const MAX_FIELD_LINES = 200;
const QUOTES = new Set(['"', "'"]);

/** Moves on when a page is turned into words another way, which changes its text and not what it says. */
export const PAGE_READ_VERSION = 4;

const MARKDOWN = "text/markdown";
const MARKDOWN_TYPES: ReadonlySet<string> = new Set([MARKDOWN, "text/plain"]);
const HAS_HTML = /^\s*<(?:!doctype|html)\b/iu;

/** A page as its document keeps it. */
export type DocumentPage = {
  contentHash: string;
  /** The pages beside it and under it, in the order it lists them: its menus, and a course's lessons. */
  links?: string[];
  mimeType: string;
  text: string;
  title: string;
  url: string;
};

/** `unavailable` may answer another time, so what was read before stays. */
export type PageProblem =
  | Extract<BrandDocumentProblem, "blocked" | "empty" | "notFound">
  | "unavailable";

export type PageRead =
  | {
      /** What the page calls itself in a browser's tab and a search result, often by its product's name. */
      heading: string;
      links: string[];
      page: DocumentPage;
      status: "read";
    }
  | { links: string[]; status: PageProblem };

const REFUSED = new Set(["401", "403", "407", "429", "451", "503"]);
const GONE = new Set(["404", "410"]);

function toPageProblem(error: Error): PageProblem {
  const status = readFailedStatus(error);

  if (status === null) {
    return "unavailable";
  }

  if (GONE.has(String(status))) {
    return "notFound";
  }

  return REFUSED.has(String(status)) ? "blocked" : "unavailable";
}

function encode(text: string): Uint8Array {
  return new TextEncoder().encode(text);
}

/** A docs file keeps its title in fields fenced at its top (https://jekyllrb.com/docs/front-matter/). */
function splitFields(text: string): { fields: string[]; words: string } {
  const lines = text.split("\n");
  const end = lines.slice(1, MAX_FIELD_LINES).findIndex((line) => line.trimEnd() === FENCE);

  return lines[0]?.trimEnd() === FENCE && end !== -1
    ? {
        fields: lines.slice(1, end + 1),
        words: lines
          .slice(end + 2)
          .join("\n")
          .trim(),
      }
    : { fields: [], words: text.trim() };
}

function readTitleField(fields: readonly string[]): string | null {
  const value = fields
    .find((line) => line.startsWith("title:"))
    ?.slice("title:".length)
    .trim();

  const isQuoted = value && QUOTES.has(value.charAt(0)) && value.endsWith(value.charAt(0));

  return (isQuoted ? value.slice(1, -1).trim() : value) || null;
}

/** Docs tools end a heading with a link to itself, named "#" or a character nobody sees. */
function toTitle(heading: string): string {
  return heading
    .replaceAll(/[\u200B\u2060\uFEFF]/gu, "")
    .replace(/\s[#¶]$/u, "")
    .trim();
}

function readHeading(text: string): string | null {
  const line = text.split("\n").find((candidate) => candidate.startsWith("#"));
  return line?.replace(/^#+/u, "").trim() || null;
}

/**
 * What draws nothing, or draws the characters around it in another order, so that what someone copies
 * isn't what they read: a terminal's own signals, marks that turn a line around and hidden tags.
 */
const UNSEEN_IN_CODE = /(?![\t\n])\p{Cc}|[\u202A-\u202E\u2066-\u2069\u{E0000}-\u{E007F}]/gu;

/** The words of a page or file, as whoever wrote it means them to be read. */
export function toTextPage({
  mimeType,
  name,
  text,
  url,
}: {
  mimeType: string;
  name: string;
  text: string;
  url: string;
}): DocumentPage | null {
  const clean = text.replaceAll(/\r\n?/gu, "\n").replaceAll(UNSEEN_IN_CODE, "");
  const { fields, words } = splitFields(clean);
  const title = (readTitleField(fields) ?? readHeading(words) ?? name).slice(0, MAX_TITLE_LENGTH);

  return words.length < MIN_CHARACTERS
    ? null
    : {
        contentHash: hashDocument({ bytes: encode(words), text: words }),
        mimeType,
        text: words,
        title,
        url,
      };
}

function nameFromUrl(url: string): string {
  const { hostname, pathname } = new URL(url);
  const last = pathname.split("/").findLast(Boolean);
  return last ? decodeRouteParam(last).replaceAll(/[-_]+/gu, " ") : hostname;
}

const toOwnMarkdown = (url: string) => {
  const address = new URL(url);
  address.pathname = `${address.pathname.replace(/\/$/u, "").replace(/\.html?$/iu, "")}.md`;
  return address.toString();
};

async function fetchMarkdown(url: string): Promise<string | null> {
  // oxlint-disable-next-line zoonk/no-silent-catch -- A page without Markdown of its own is read from its HTML.
  const { data } = await safeAsync(() =>
    fetchDocument(url, { deadlineMs: PAGE_DEADLINE_MS, maxBytes: PAGE_BYTES }),
  );

  if (!data || !MARKDOWN_TYPES.has(data.contentType)) {
    return null;
  }

  const text = decodePage({ bytes: data.bytes, charset: data.charset, isHtml: false });
  return HAS_HTML.test(text) ? null : text;
}

/** Whether a site answers with a page's Markdown when its address ends in `.md`, as many docs do. */
export async function hasOwnMarkdown(url: string): Promise<boolean> {
  return new URL(url).pathname !== "/" && (await fetchMarkdown(toOwnMarkdown(url))) !== null;
}

/** The pages a page's fields name, which is how some sites say a course's lessons in order. */
const listFieldPages = (fields: readonly string[]) =>
  fields
    .flatMap((line) => [...line.matchAll(FIELD_ADDRESS)].map(([address]) => address))
    .map((address) => address.replace(/\.md$/iu, ""));

/** The page's own Markdown is what its writer typed, so it's better than any reading of its HTML. */
async function readWords({
  html,
  isMarkdownSite,
  markdownUrl,
  url,
}: {
  html: string;
  isMarkdownSite: boolean;
  markdownUrl: string | null;
  url: string;
}): Promise<{ listed: string[]; text: string }> {
  const address = markdownUrl ?? (isMarkdownSite ? toOwnMarkdown(url) : null);
  const own = address && isPageOf({ base: new URL(url).origin, url: address });
  const markdown = own ? await fetchMarkdown(address) : null;
  const { fields, words } = splitFields(markdown ?? "");

  return {
    listed: listFieldPages(fields),
    text: words.length >= MIN_CHARACTERS ? words : toPageMarkdown({ html, url }),
  };
}

function listPagesNear(url: string, links: readonly string[]): string[] {
  const folder = new URL(toPath(url).replace(/\/[^/]*$/u, "") || "/", url).toString();

  const near = links.filter(
    (link) =>
      URL.canParse(link) &&
      readPathUnder({ base: folder, url: link }) &&
      isLinkedPageOf({ base: folder, url: link }),
  );

  return listNewAddresses({ found: near, known: [] }).slice(0, MAX_LINKS);
}

async function readHtml(document: FetchedDocument, isMarkdownSite: boolean): Promise<PageRead> {
  const { readPageTags } = await import("../../../library/products/page-tags");
  const { url } = document;
  const html = decodePage({ bytes: document.bytes, charset: document.charset, isHtml: true });
  const { heading, links, markdownUrl } = readPageTags({ html, url });
  const { listed, text } = await readWords({ html, isMarkdownSite, markdownUrl, url });
  const name = toTitle(heading.topHeading || heading.title) || nameFromUrl(url);

  const page = toTextPage({
    mimeType: HTML,
    name,
    text: writeVideo(text, findPageVideo({ html, text })),
    url,
  });

  return page
    ? {
        heading: [heading.title, heading.description].filter(Boolean).join("\n"),
        links,
        page: { ...page, links: listPagesNear(url, [...listed, ...links]), title: name },
        status: "read",
      }
    : { links, status: "empty" };
}

async function readFile(document: FetchedDocument): Promise<PageRead> {
  const { text } = await parseDocument({
    bytes: document.bytes,
    charset: document.charset,
    contentType: document.contentType,
  });

  const page = toTextPage({
    mimeType: document.contentType,
    name: nameFromUrl(document.url),
    text: text ?? "",
    url: document.url,
  });

  return page ? { heading: "", links: [], page, status: "read" } : { links: [], status: "empty" };
}

/** One page of the site or section at `base`, and where its links lead. */
export async function readDocumentPage({
  base,
  isMarkdownSite = false,
  url,
}: {
  /** Null for a page someone gave by itself, which can have moved anywhere. */
  base: string | null;
  /** Its pages have Markdown at their address with `.md` after it. */
  isMarkdownSite?: boolean;
  url: string;
}): Promise<PageRead> {
  const { data: document, error } = await safeAsync(() =>
    fetchDocument(url, { deadlineMs: PAGE_DEADLINE_MS, maxBytes: PAGE_BYTES }),
  );

  if (error) {
    return { links: [], status: toPageProblem(error) };
  }

  // A page that moved off the site is somebody else's words.
  if (base && !isPageOf({ base, url: document.url })) {
    return { links: [], status: "notFound" };
  }

  if (!READABLE_TYPES.has(document.contentType)) {
    return { links: [], status: "empty" };
  }

  const { data: read, error: unreadable } = await safeAsync(() =>
    document.contentType === HTML ? readHtml(document, isMarkdownSite) : readFile(document),
  );

  return unreadable ? { links: [], status: "empty" } : read;
}
