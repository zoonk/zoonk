import "server-only";
import { type PageReading } from "@zoonk/ai/tasks/research/read-page-tool";
import { type OfficeContentNode, parseOffice } from "officeparser";
import { decodePage } from "./decode-page";
import { type FetchedDocument, fetchDocument } from "./fetch-document";

/** FIPI's page of every ЕГЭ paper's files, menus included, is about 45,000 characters. */
const MAX_PAGE_LENGTH = 60_000;

/** A page's own links are relative to it; a reader outside the page needs where they lead. */
function resolveLinks({ nodes, url }: { nodes: OfficeContentNode[]; url: string }): void {
  for (const node of nodes) {
    if (node.type === "text" && node.metadata?.link && node.metadata.linkType !== "internal") {
      node.metadata.link = URL.canParse(node.metadata.link, url)
        ? new URL(node.metadata.link, url).toString()
        : node.metadata.link;
    }

    resolveLinks({ nodes: node.children ?? [], url });
  }
}

/**
 * The page as text with where each link leads, which a stored source's text drops: an organizer's
 * download button often names its file only in its link (FIPI's "Скачать" for each ЕГЭ paper).
 */
export async function readPageLinks(document: FetchedDocument): Promise<PageReading> {
  if (document.contentType !== "text/html") {
    return { contentType: document.contentType, kind: "file", url: document.url };
  }

  const page = decodePage({ bytes: document.bytes, charset: document.charset, isHtml: true });
  const ast = await parseOffice(Buffer.from(page), { fileType: "html", ignorePageGeometry: true });

  resolveLinks({ nodes: ast.content, url: document.url });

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

export async function readPage(url: string): Promise<PageReading> {
  return readPageLinks(await fetchDocument(url));
}
