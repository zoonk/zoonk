import "server-only";
import { type JudgedPage } from "@zoonk/ai/tasks/research/brand-page-kind";
import { safeAsync } from "@zoonk/utils/error";
import { decodePage } from "../sources/decode-page";
import { PermanentDocumentError, fetchDocument } from "../sources/fetch-document";
import { type PageTags } from "./page-tags";
import { toNameKey } from "./product-keys";
import { toRegistrableDomain } from "./registrable-domain";
import { isOnProductSite } from "./site-addresses";

export type InspectedPage = { domain: string; tags: PageTags; url: string };

/** Enough text to read; a page a script draws, such as a help site's empty shell, has almost none. */
const MIN_TEXT_LENGTH = 300;

export function linksToDomain({ domain, page }: { domain: string; page: InspectedPage }): boolean {
  return page.tags.links.some((link) => toRegistrableDomain(link) === domain);
}

export function linksToProduct({ page, product }: { page: InspectedPage; product: InspectedPage }) {
  return page.tags.links.some((link) => isOnProductSite({ productUrl: product.url, url: link }));
}

export function namesProduct({
  nameKey,
  page,
  product,
}: {
  nameKey: string;
  page: InspectedPage;
  product: InspectedPage;
}): boolean {
  return page.tags.namedLinks.some(
    (link) =>
      isOnProductSite({ productUrl: product.url, url: link.url }) &&
      toNameKey(link.name).includes(nameKey),
  );
}

export async function inspectPage(url: string): Promise<InspectedPage | null> {
  const fetched = await fetchDocument(url);
  const domain = toRegistrableDomain(fetched.url);

  // Only what arrived over HTTPS is evidence of who publishes a page.
  if (!domain || !fetched.contentType.includes("html") || !fetched.url.startsWith("https:")) {
    return null;
  }

  const { readPageTags } = await import("./page-tags");

  return {
    domain,
    tags: readPageTags({
      html: decodePage({ bytes: fetched.bytes, charset: fetched.charset, isHtml: true }),
      url: fetched.url,
    }),
    url: fetched.url,
  };
}

export type Fetched = { error: unknown; page: InspectedPage | null; url: string };

export async function inspectAll(urls: readonly string[]): Promise<Fetched[]> {
  const unique = [...new Set(urls)];
  // oxlint-disable-next-line zoonk/no-silent-catch -- A page that doesn't answer is only missing evidence; its host goes to the next search.
  const settled = await Promise.allSettled(unique.map((url) => inspectPage(url)));

  return settled.map((result, index) => ({
    error: result.status === "rejected" ? (result.reason as unknown) : null,
    page: result.status === "fulfilled" ? result.value : null,
    url: unique[index] ?? "",
  }));
}

export function isReadable(page: InspectedPage | null): page is InspectedPage {
  return page !== null && page.tags.textLength >= MIN_TEXT_LENGTH;
}

export function toJudgedPage(page: InspectedPage): JudgedPage {
  const { description, title, topHeading } = page.tags.heading;
  return { description, title, topHeading, url: page.url };
}

/** What a docs or releases page says it is, for the brand-page judgment; null when it's no page. */
export async function readJudgedPage(url: string): Promise<JudgedPage | null> {
  const { data: page, error } = await safeAsync(() => inspectPage(url));

  if (error instanceof PermanentDocumentError) {
    return null;
  }

  if (error) {
    throw error;
  }

  return page && toJudgedPage(page);
}
