import "server-only";
import { findOnBrandSite } from "@zoonk/ai/tasks/brands/find-on-brand-site";
import { DbNull, prisma } from "@zoonk/db";
import { lockBrandProducts } from "../../library/products/brand-lock";
import { toNameKey } from "../../library/products/product-keys";
import { countOnceToday } from "../_utils/daily-count";
import {
  type DocumentPage,
  type PageProblem,
  readDocumentPage,
} from "../documents/_utils/document-page";
import { isLinkedPageOf } from "../documents/_utils/site-addresses";
import { saveDocumentPages } from "../documents/save-document-pages";
import { holdsPassage, keepProductClaims } from "../pages/brand-page-claims";
import { pickSiteLinks } from "../pages/pick-site-links";
import { listCompanyProducts } from "../products/list-company-products";
import { findBrandSubscription } from "../sites/subscription";
import { type FoundProduct } from "./findings";
import { isOwnWebsite } from "./own-websites";

const LINKED_PAGES = 4;
/** What the model reads of each page. The whole page is kept. */
const MAX_HOME_CHARACTERS = 14_000;
const MAX_LINKED_CHARACTERS = 6000;
/** Past what a company connects in a day. One that doesn't pay leads to more of our work for each. */
const MAX_DAILY_SEARCHES = { paid: 30, unpaid: 3 };

export type WebsiteReading =
  | { problem: PageProblem; status: "failed" }
  | { sourceIds: string[]; status: "read" };

/**
 * The website's first page and the first ones its menu leads to, in seconds. Every page is under the
 * address the company connected, so a neighbor on the same host is never read as its own.
 */
export async function readWebsitePages({
  documentId,
  runId,
  url,
}: {
  documentId: string;
  runId: string;
  url: string;
}): Promise<WebsiteReading> {
  const home = await readDocumentPage({ base: url, url });

  if (home.status !== "read") {
    return { problem: home.status, status: "failed" };
  }

  const picked = pickSiteLinks({
    count: LINKED_PAGES,
    home: home.page.url,
    links: home.links.filter((link) => isLinkedPageOf({ base: url, url: link })),
  });

  const linked = await Promise.all(
    picked.map((link) => readDocumentPage({ base: url, url: link })),
  );

  const pages = [home, ...linked].flatMap((read) => (read.status === "read" ? read.page : []));

  return { sourceIds: await saveDocumentPages({ documentId, pages, runId }), status: "read" };
}

type SavedPage = Pick<DocumentPage, "text" | "title" | "url"> & { sourceId: string };

async function loadPages(documentId: string, sourceIds: readonly string[]): Promise<SavedPage[]> {
  const sources = await prisma.source.findMany({
    select: { extractedText: true, id: true, title: true, url: true },
    where: { brandDocuments: { some: { documentId } }, id: { in: [...sourceIds] } },
  });

  return sources
    .toSorted((one, other) => sourceIds.indexOf(one.id) - sourceIds.indexOf(other.id))
    .flatMap(({ extractedText, id, title, url }) =>
      extractedText && url ? [{ sourceId: id, text: extractedText, title, url }] : [],
    );
}

function toPrompt(pages: readonly SavedPage[]): string {
  return pages
    .map(({ text, title, url }, index) =>
      [
        `# ${url}`,
        title,
        text.slice(0, index === 0 ? MAX_HOME_CHARACTERS : MAX_LINKED_CHARACTERS),
      ].join("\n"),
    )
    .join("\n\n");
}

/** One search is claimed before its model call, under the lock everything about products takes. */
async function claimSearch(organizationId: string): Promise<boolean> {
  const subscription = await findBrandSubscription({ organizationId });

  return prisma.$transaction(async (tx) => {
    await lockBrandProducts(tx, organizationId);

    return countOnceToday(tx, {
      key: `brand-website-search:${organizationId}`,
      limit: subscription ? MAX_DAILY_SEARCHES.paid : MAX_DAILY_SEARCHES.unpaid,
    });
  });
}

/**
 * What a website of the company's offers that its page doesn't show. Null for a website nobody showed
 * is the company's, whose products would then speak in its name.
 */
export async function findWebsiteProducts({
  documentId,
  runId,
  sourceIds,
}: {
  documentId: string;
  runId: string;
  /** What its reading saved, the website's own first page first. */
  sourceIds: readonly string[];
}): Promise<FoundProduct[] | null> {
  const document = await prisma.brandDocument.findFirst({
    include: {
      organization: { select: { brandPages: { select: { language: true } }, domain: true } },
    },
    where: { archivedAt: null, audience: "public", id: documentId, origin: "site", runId },
  });

  const { domain } = document?.organization ?? { domain: null };

  if (!document || !domain || !isOwnWebsite({ domain, website: document })) {
    return null;
  }

  const { organizationId } = document;
  const languages = document.organization.brandPages.map((page) => page.language);
  const [main = "en"] = languages;

  const [pages, products, everyName] = await Promise.all([
    loadPages(documentId, sourceIds),
    listCompanyProducts({ language: main, organizationId }),
    prisma.product.findMany({
      select: { aliases: true, normalizedName: true },
      where: { organizationId },
    }),
  ]);

  if (pages.length === 0 || languages.length === 0 || !(await claimSearch(organizationId))) {
    return [];
  }

  const text = toPrompt(pages);

  const { data } = await findOnBrandSite({
    analytics: { traceId: runId },
    domain,
    known: products.map(({ description, line, name }) => ({ line: line ?? description, name })),
    languages,
    pages: text,
  });

  const taken = new Set(
    everyName.flatMap(({ aliases, normalizedName }) => [normalizedName, ...aliases]),
  );

  const kept = keepProductClaims({ pages: text, products: data.products }).filter(
    ({ name }) => !taken.has(toNameKey(name)),
  );

  return kept.flatMap(({ customersKnow, lines, name, quote }, index) => {
    const page = pages.find(({ text: words, title }) => holdsPassage(`${title}\n${words}`, quote));
    const source = page ?? pages[0];

    return source
      ? [
          {
            customersKnow: customersKnow || null,
            key: `P${index + 1}`,
            lines,
            name,
            sourceId: source.sourceId,
            website: document.url ?? source.url,
          },
        ]
      : [];
  });
}

/** Internal workflow bridge. What was found before and nobody took gives way to what's there now. */
export async function saveFindings({
  documentId,
  products,
  runId,
}: {
  documentId: string;
  products: FoundProduct[];
  runId: string;
}): Promise<void> {
  await prisma.brandDocument.updateMany({
    data: { findings: products.length > 0 ? { products, revision: runId } : DbNull },
    where: { archivedAt: null, id: documentId, runId },
  });
}
