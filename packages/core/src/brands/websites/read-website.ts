import "server-only";
import { findOnBrandSite } from "@zoonk/ai/tasks/brands/find-on-brand-site";
import { db, matching, tables } from "@zoonk/db";
import { toNameKey } from "../../library/products/product-keys";
import {
  type DocumentPage,
  type PageProblem,
  readDocumentPage,
} from "../documents/_utils/document-page";
import { getMainLanguage } from "../documents/_utils/main-language";
import { isLinkedPageOf, toAddressKey } from "../documents/_utils/site-addresses";
import { withoutTranslations } from "../documents/_utils/translations";
import { saveDocumentPages } from "../documents/save-document-pages";
import { holdsPassage, keepProductClaims } from "../pages/brand-page-claims";
import { pickSiteLinks } from "../pages/pick-site-links";
import { listCompanyProducts } from "../products/list-company-products";
import { type FoundProduct } from "./findings";
import { isOwnWebsite } from "./own-websites";
import { isLinkedHelp, proveByLinks } from "./prove-by-links";
import { listTakenNames } from "./taken-names";
import { claimWebsiteSearch } from "./website-searches";

const LINKED_PAGES = 4;
/** What the model reads of each page. The whole page is kept. */
const MAX_HOME_CHARACTERS = 14_000;
const MAX_LINKED_CHARACTERS = 6000;

export type WebsiteReading =
  | { problem: PageProblem; status: "failed" }
  | { pages: ReadPage[]; status: "read" }
  /** Nobody showed it's the company's, whose page its products would speak for, or it had enough today. */
  | { status: "skipped" };

/** A saved page, and what it calls itself outside its own words. */
type ReadPage = { heading: string; sourceId: string };

/**
 * The website's first page and the first ones its menu leads to, in seconds. Every page is under the
 * address the company connected, so a neighbor on the same host is never read as its own.
 */
export async function readWebsitePages({
  documentId,
  runId,
}: {
  documentId: string;
  runId: string;
}): Promise<WebsiteReading> {
  const document = await db.query.brandDocuments.findFirst({
    where: {
      archivedAt: { isNull: true },
      audience: "public",
      id: documentId,
      origin: "site",
      runId,
    },
    with: {
      organization: {
        columns: { domain: true },
        with: { brandSite: { columns: { linkedSites: true } } },
      },
    },
  });

  if (!document?.url) {
    return { status: "skipped" };
  }

  const { organization, organizationId, url } = document;
  const { brandSite, domain: ownDomain } = organization;
  const isOwn = isOwnWebsite({ domain: ownDomain, website: document });
  const mayBeOwn = isOwn || isLinkedHelp({ linkedSites: brandSite?.linkedSites ?? [], url });

  if (!mayBeOwn || !(await claimWebsiteSearch(organizationId))) {
    return { status: "skipped" };
  }

  if (!isOwn && !(await proveByLinks({ documentId, organizationId, ownDomain, url }))) {
    return { status: "skipped" };
  }

  const home = await readDocumentPage({ base: url, url });

  if (home.status !== "read") {
    return { problem: home.status, status: "failed" };
  }

  const links = home.links.filter((link) => isLinkedPageOf({ base: url, url: link }));

  const picked = pickSiteLinks({
    count: LINKED_PAGES,
    home: home.page.url,
    links: withoutTranslations({
      addresses: links,
      among: [url, ...links],
      base: url,
      language: await getMainLanguage(organizationId),
    }),
  });

  const linked = await Promise.all(
    picked.map((link) => readDocumentPage({ base: url, url: link })),
  );

  const reads = [home, ...linked].flatMap((read) => (read.status === "read" ? [read] : []));

  // Two links can lead to one page, which is saved once.
  const distinct = [...new Map(reads.map((read) => [toAddressKey(read.page.url), read])).values()];

  const sourceIds = await saveDocumentPages({
    documentId,
    pages: distinct.map((read) => read.page),
    runId,
  });

  return {
    pages: sourceIds.map((sourceId, index) => ({
      heading: distinct[index]?.heading ?? "",
      sourceId,
    })),
    status: "read",
  };
}

type SavedPage = Pick<DocumentPage, "text" | "title" | "url"> & ReadPage;

async function loadPages(documentId: string, read: readonly ReadPage[]): Promise<SavedPage[]> {
  const sources = await db.query.sources.findMany({
    columns: { extractedText: true, id: true, title: true, url: true },
    where: { brandDocuments: { documentId }, id: { in: read.map((page) => page.sourceId) } },
  });

  return read.flatMap((page) => {
    const source = sources.find(({ id }) => id === page.sourceId);

    return source?.extractedText && source.url
      ? [{ ...page, text: source.extractedText, title: source.title, url: source.url }]
      : [];
  });
}

function toPrompt(pages: readonly SavedPage[]): string {
  return pages
    .map(({ heading, text, title, url }, index) =>
      [
        `# ${url}`,
        heading,
        title,
        text.slice(0, index === 0 ? MAX_HOME_CHARACTERS : MAX_LINKED_CHARACTERS),
      ].join("\n"),
    )
    .join("\n\n");
}

/** What a website of the company's offers that its page doesn't show. */
export async function findWebsiteProducts({
  documentId,
  read,
  runId,
}: {
  documentId: string;
  /** What its reading saved, the website's own first page first. */
  read: readonly ReadPage[];
  runId: string;
}): Promise<FoundProduct[]> {
  const document = await db.query.brandDocuments.findFirst({
    where: { archivedAt: { isNull: true }, id: documentId, runId },
    with: {
      organization: {
        columns: { domain: true },
        with: {
          brandPages: { columns: { language: true } },
          brandSite: { columns: { languages: true } },
        },
      },
    },
  });

  if (!document?.organization.domain) {
    return [];
  }

  const { organization, organizationId } = document;
  const written = organization.brandPages.map((page) => page.language);
  // Before its academy is written, the ones it will be written in.
  const languages = written.length > 0 ? written : (organization.brandSite?.languages ?? []);
  const [main = "en"] = languages;

  const [pages, products, taken] = await Promise.all([
    loadPages(documentId, read),
    listCompanyProducts({ language: main, organizationId }),
    listTakenNames(organizationId),
  ]);

  if (pages.length === 0 || languages.length === 0) {
    return [];
  }

  const text = toPrompt(pages);

  const { data } = await findOnBrandSite({
    analytics: { traceId: runId },
    domain: document.organization.domain,
    known: products.map(({ description, line, name }) => ({ line: line ?? description, name })),
    languages,
    pages: text,
  });

  const kept = keepProductClaims({ pages: text, products: data.products }).filter(
    ({ name }) => !taken.has(toNameKey(name)),
  );

  return kept.flatMap(({ customersKnow, lines, name, quote }, index) => {
    const page = pages.find(({ heading, text: words, title }) =>
      holdsPassage([heading, title, words].join("\n"), quote),
    );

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

/**
 * Internal workflow bridge. What was found before and nobody took gives way to what's there now. It
 * counts as read from here: a paying company's whole website takes minutes more.
 */
export async function saveFindings({
  documentId,
  products,
  runId,
}: {
  documentId: string;
  products: FoundProduct[];
  runId: string;
}): Promise<void> {
  await db
    .update(tables.brandDocuments)
    .set({
      findings: products.length > 0 ? { products, revision: runId } : null,
      readAt: new Date(),
    })
    .where(matching.brandDocuments({ archivedAt: { isNull: true }, id: documentId, runId }));
}
