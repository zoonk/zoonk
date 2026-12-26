import "server-only";
import { type BrandDocumentProblem } from "@zoonk/db/enums";
import { safeAsync } from "@zoonk/utils/error";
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
import { isPageOf } from "./site-addresses";

const PAGE_DEADLINE_MS = 15_000;
const PAGE_BYTES = 5_000_000;
/** Less than this is a page only its scripts draw, or a list of links. */
const MIN_CHARACTERS = 120;
const MAX_TITLE_LENGTH = 300;

const HTML = "text/html";
const READABLE_TYPES = new Set([HTML, PDF_CONTENT_TYPE, "text/markdown", "text/plain"]);
const FENCE = "---";
/** Past this the fence opens a page's first section, not its fields. */
const MAX_FIELD_LINES = 200;
const QUOTES = new Set(['"', "'"]);

/** A page as its document keeps it. */
export type DocumentPage = {
  contentHash: string;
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
  const clean = text.replaceAll("\u0000", "");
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

async function readHtml(document: FetchedDocument): Promise<PageRead> {
  const { readPageTags } = await import("../../../library/products/page-tags");
  const html = decodePage({ bytes: document.bytes, charset: document.charset, isHtml: true });
  const { heading, links } = readPageTags({ html, url: document.url });

  const { text } = await parseDocument({
    bytes: encode(toArticleHtml(html)),
    charset: "utf8",
    contentType: HTML,
  });

  const name = toTitle(heading.topHeading || heading.title) || nameFromUrl(document.url);
  const page = toTextPage({ mimeType: HTML, name, text: text ?? "", url: document.url });

  return page
    ? {
        heading: [heading.title, heading.description].filter(Boolean).join("\n"),
        links,
        page: { ...page, title: name },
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
  url,
}: {
  base: string;
  url: string;
}): Promise<PageRead> {
  const { data: document, error } = await safeAsync(() =>
    fetchDocument(url, { deadlineMs: PAGE_DEADLINE_MS, maxBytes: PAGE_BYTES }),
  );

  if (error) {
    return { links: [], status: toPageProblem(error) };
  }

  // A page that moved off the site is somebody else's words.
  if (!isPageOf({ base, url: document.url })) {
    return { links: [], status: "notFound" };
  }

  if (!READABLE_TYPES.has(document.contentType)) {
    return { links: [], status: "empty" };
  }

  const { data: read, error: unreadable } = await safeAsync(() =>
    document.contentType === HTML ? readHtml(document) : readFile(document),
  );

  return unreadable ? { links: [], status: "empty" } : read;
}
