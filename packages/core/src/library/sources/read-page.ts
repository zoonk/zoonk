import "server-only";
import { type PageReading } from "@zoonk/ai/tasks/research/read-page-tool";
import { type OfficeContentNode } from "officeparser";
import { decodePage } from "./decode-page";
import { type FetchedDocument, fetchDocument } from "./fetch-document";
import { hashDocument, parseDocument } from "./parse-document";
import { type ReadScan, readPublicText } from "./read-public-pdf";

/** FIPI's page of every ЕГЭ paper's files, menus included, is about 45,000 characters. */
const MAX_PAGE_LENGTH = 60_000;

const BASE_HREF = /<base\b[^>]*\bhref\s*=\s*["']?(?<href>[^"'\s>]+)/iu;

/** Where the page's relative links start: its `<base>` when it names one, else its own address. */
function findBaseUrl({ page, url }: { page: string; url: string }): string {
  const href = BASE_HREF.exec(page)?.groups?.href;
  return href && URL.canParse(href, url) ? new URL(href, url).toString() : url;
}

function resolveLink({ base, link }: { base: string; link: string }): string {
  return URL.canParse(link, base) ? new URL(link, base).toString() : link;
}

/**
 * A page's own links are relative to it, and a reader outside the page needs where they lead. A
 * linked picture (a PDF icon as the download button) becomes its words, since pictures are dropped.
 */
function resolveLinks({ base, nodes }: { base: string; nodes: OfficeContentNode[] }): void {
  for (const node of nodes) {
    if (node.type === "text" && node.metadata?.link && node.metadata.linkType !== "internal") {
      node.metadata.link = resolveLink({ base, link: node.metadata.link });
    }

    if (node.type === "image" && node.metadata?.link && node.metadata.linkType !== "internal") {
      const link = resolveLink({ base, link: node.metadata.link });
      const text = node.metadata.altText || node.metadata.title || link;

      Object.assign(node, { metadata: { link, linkType: "external" }, text, type: "text" });
    }

    resolveLinks({ base, nodes: node.children ?? [] });
  }
}

/** A fetched page as text with where each link leads. */
export async function readPageLinks(document: FetchedDocument): Promise<PageReading> {
  if (document.contentType !== "text/html") {
    return { contentType: document.contentType, kind: "file", url: document.url };
  }

  const page = decodePage({ bytes: document.bytes, charset: document.charset, isHtml: true });
  const { parseOffice } = await import("officeparser");
  const ast = await parseOffice(Buffer.from(page), { fileType: "html", ignorePageGeometry: true });

  resolveLinks({ base: findBaseUrl({ page, url: document.url }), nodes: ast.content });

  const { value } = await ast.to("markdown", {
    generateIds: false,
    ignoreInternalLinks: true,
    includeFormatting: false,
    includeImages: "none",
  });

  const text = value.replaceAll(/\n{3,}/gu, "\n\n").trim();

  return {
    cut: text.length > MAX_PAGE_LENGTH,
    kind: "page",
    text: text.slice(0, MAX_PAGE_LENGTH),
    url: document.url,
  };
}

/**
 * The page as text with where each link leads, which a stored source's text drops: an organizer's
 * download button often names its file only in its link (FIPI's "Скачать" for each ЕГЭ paper).
 */
export async function readPage(url: string): Promise<PageReading> {
  return readPageLinks(await fetchDocument(url));
}

/**
 * A page as `readPage` reads it, and a document file as the text the app stores from it, so a lookup
 * whose quotes are checked against that text sees it first.
 */
export async function readExamDocument(url: string, readScan?: ReadScan): Promise<PageReading> {
  const document = await fetchDocument(url);

  if (document.contentType === "text/html") {
    return readPageLinks(document);
  }

  const parsed = await parseDocument({
    bytes: document.bytes,
    charset: document.charset,
    contentType: document.contentType,
    topic: "exam",
  });

  const { extractedText } =
    parsed.visualPages && readScan
      ? await readPublicText({
          bytes: document.bytes,
          contentHash: hashDocument({ bytes: document.bytes, ...parsed }),
          parsed,
          readScan,
          topic: "exam",
        })
      : { extractedText: parsed.text };

  const text = extractedText ?? "";

  return {
    cut: text.length > MAX_PAGE_LENGTH,
    kind: "page",
    text: text.slice(0, MAX_PAGE_LENGTH),
    url: document.url,
  };
}
