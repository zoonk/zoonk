import "server-only";
import { type BrandDocument, type Filter, asc, db, desc, matching, tables } from "@zoonk/db";
import { isUuid } from "@zoonk/utils/uuid";
import { CURRENT_STEPS } from "../../library/lessons/lesson-versions";
import { isHosted, toRegistrableDomain } from "../../library/products/registrable-domain";
import { sourceStructureSchema } from "../../library/sources/source-contract";
import { type BrandRefusal } from "../_utils/brand-actor";
import { getBrandReader } from "../_utils/brand-reader";
import { LIST_PAGE_SIZE, countPages, getPageOffset, toListPage } from "../_utils/list-page";
import { readFindings } from "../websites/findings";
import { isOwnWebsite } from "../websites/own-websites";
import { countSources } from "./_utils/count-sources";
import { getMainLanguage } from "./_utils/main-language";
import { type DocumentUse, isWebsite, toDocumentUse } from "./contract";
import { readAgain, skipUnread } from "./register-document";

export type DocumentSummary = Pick<
  BrandDocument,
  "id" | "origin" | "pagesFound" | "problem" | "title" | "unreadPages" | "url"
> & {
  /** Where someone shows it's theirs, such as acme.com. Null for a file. */
  domain: string | null;
  /** Pages read so far, or a file's own. Null while there are none. */
  pages: number | null;
  /** Its products on the company's page, by name. */
  products: { id: string; name: string; slug: string }[];
  /** When it was last read whole, as an ISO instant. */
  readAt: string | null;
  reading: boolean;
  use: DocumentUse;
  /** Null for a file, a folder or an address that isn't for customers. */
  website: WebsiteSummary | null;
};

type WebsiteSummary = {
  /** The company's page was made from it, so it stays. */
  isMain: boolean;
  /** Kept at someone else's domain, where the company has no mailbox and no DNS to show it with. */
  isHosted: boolean;
  /** Shown to be the company's own. Until then nothing on it reaches the page. */
  isOwn: boolean;
  /** Products waiting for the company to add them or leave them. */
  found: number;
};

const DOCUMENT_SHAPE = {
  extras: { pageCount: countSources },
  with: {
    organization: { columns: { domain: true } },
    products: {
      columns: { id: true, name: true, slug: true },
      orderBy: { id: "asc" },
      where: { archivedAt: { isNull: true } },
    },
    sources: {
      columns: {},
      limit: 1,
      orderBy: { sourceId: "asc" },
      with: { source: { columns: { structure: true } } },
    },
  },
} as const;

type DocumentRow = BrandDocument & {
  organization: { domain: string | null };
  pageCount: number;
  products: { id: string; name: string; slug: string }[];
  sources: { source: { structure: unknown } }[];
};

function toWebsite(row: DocumentRow): WebsiteSummary | null {
  return isWebsite(row)
    ? {
        found: readFindings(row.findings)?.products.length ?? 0,
        isHosted: row.url !== null && isHosted(row.url),
        isMain: row.isMain,
        isOwn: isOwnWebsite({ domain: row.organization.domain, website: row }),
      }
    : null;
}

function toSummary(row: DocumentRow): DocumentSummary {
  const file = row.origin === "upload" ? row.sources[0]?.source : null;
  const filePages = sourceStructureSchema.safeParse(file?.structure).data?.pages;

  const reading = row.state === "owed" || row.state === "reading";

  return {
    domain: row.origin === "upload" || !row.url ? null : toRegistrableDomain(row.url),
    id: row.id,
    origin: row.origin,
    pages: filePages ?? (row.pageCount || null),
    pagesFound: row.pagesFound,
    problem: row.state === "failed" ? row.problem : null,
    products: row.products,
    readAt: row.readAt?.toISOString() ?? null,
    reading,
    // One that couldn't be read whole leaves the document as it was.
    title: (reading && row.replacementTitle) || row.title,
    unreadPages: row.unreadPages,
    url: row.origin === "upload" ? null : row.url,
    use: toDocumentUse(row),
    website: toWebsite(row),
  };
}

/** A company's Docs, as its whole team sees them. */
export async function listBrandDocuments({
  organizationId,
  page: asked,
}: { organizationId?: string; page?: number } = {}): Promise<
  | BrandRefusal
  | {
      documents: DocumentSummary[];
      page: number;
      pages: number;
      status: "ready";
      subscribed: boolean;
    }
> {
  "use cache: private";

  const reader = await getBrandReader(organizationId);

  if (reader.status !== "ready") {
    return reader;
  }

  const page = toListPage(asked);

  const where = {
    archivedAt: { isNull: true },
    organizationId: reader.organizationId,
  } satisfies Filter<"brandDocuments">;

  const [rows, total] = await Promise.all([
    db.query.brandDocuments.findMany({
      ...DOCUMENT_SHAPE,
      limit: LIST_PAGE_SIZE,
      offset: getPageOffset(page),
      // Websites come first, as the enum lists them.
      orderBy: (row) => [desc(row.isMain), asc(row.origin), asc(row.createdAt), asc(row.id)],
      where,
    }),
    db.$count(tables.brandDocuments, matching.brandDocuments(where)),
  ]);

  return {
    documents: rows.map((row) => toSummary(row)),
    page,
    pages: countPages(total),
    status: "ready",
    subscribed: reader.subscribed,
  };
}

export type DocumentPageRow = { id: string; title: string; url: string | null };

/** One document: what was read from it, and how many of the company's lessons were written from it. */
export async function getBrandDocument({
  documentId,
  organizationId,
  page: asked,
}: {
  documentId: string;
  organizationId?: string;
  page?: number;
}): Promise<
  | BrandRefusal
  | {
      document: DocumentSummary;
      /** What its website can add to the page now, in the page's main language. */
      findings: {
        products: { key: string; line: string; name: string }[];
        revision: string;
      } | null;
      lessons: number;
      page: number;
      pages: number;
      rows: DocumentPageRow[];
      status: "ready";
      subscribed: boolean;
    }
> {
  "use cache: private";

  const reader = await getBrandReader(organizationId);

  if (reader.status !== "ready") {
    return reader;
  }

  const row = isUuid(documentId)
    ? await db.query.brandDocuments.findFirst({
        ...DOCUMENT_SHAPE,
        where: {
          archivedAt: { isNull: true },
          id: documentId,
          organizationId: reader.organizationId,
        },
      })
    : null;

  if (!row) {
    return { status: "notFound" };
  }

  const findings = readFindings(row.findings);
  const main = findings && (await getMainLanguage(reader.organizationId));
  const page = toListPage(asked);
  const ofDocument = { brandDocuments: { documentId } } satisfies Filter<"sources">;

  const [rows, total, lessons] = await Promise.all([
    db.query.sources.findMany({
      columns: { id: true, title: true, url: true },
      limit: LIST_PAGE_SIZE,
      offset: getPageOffset(page),
      orderBy: (source) => [asc(source.title), asc(source.id)],
      where: ofDocument,
    }),
    db.$count(tables.sources, matching.sources(ofDocument)),
    db.$count(
      tables.lessons,
      matching.lessons({
        contentStatus: "completed",
        homeChapter: { homeCourse: { archivedAt: { isNull: true } } },
        organizationId: reader.organizationId,
        steps: { ...CURRENT_STEPS, sources: { source: ofDocument } },
      }),
    ),
  ]);

  return {
    // Counted with the rows, since more may have been read since the document was.
    document: toSummary({ ...row, pageCount: total }),
    findings: findings && {
      products: findings.products.map(({ key, lines, name }) => ({
        key,
        line: lines[main ?? ""] ?? Object.values(lines)[0] ?? "",
        name,
      })),
      revision: findings.revision,
    },
    lessons,
    page,
    pages: countPages(total),
    rows,
    status: "ready",
    subscribed: reader.subscribed,
  };
}
