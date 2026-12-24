import "server-only";
import { type BrandDocument, type BrandDocumentInclude, prisma } from "@zoonk/db";
import { isUuid } from "@zoonk/utils/uuid";
import { revalidateCacheTags } from "../../cache/revalidate-cache-tags";
import { brandTeamTag } from "../../cache/tags";
import { oweFollowUps } from "../../follow-ups/owe-follow-ups";
import { CURRENT_STEPS } from "../../library/lessons/lesson-versions";
import { isHosted, toRegistrableDomain } from "../../library/products/registrable-domain";
import { sourceStructureSchema } from "../../library/sources/source-contract";
import { type BrandRefusal, getBrandActor } from "../_utils/brand-actor";
import { getBrandReader } from "../_utils/brand-reader";
import { LIST_PAGE_SIZE, countPages, getPageOffset, toListPage } from "../_utils/list-page";
import { claimSetupUse, getSourceEditor } from "../_utils/setup";
import { readFindings } from "../websites/findings";
import { isOwnWebsite } from "../websites/own-websites";
import { hasWebsiteSearchLeft } from "../websites/website-searches";
import { getMainLanguage } from "./_utils/main-language";
import { type DocumentUse, isWebsite, toDocumentUse } from "./contract";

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

const DOCUMENT_INCLUDE = {
  _count: { select: { sources: true } },
  organization: { select: { domain: true } },
  products: {
    orderBy: { id: "asc" },
    select: { id: true, name: true, slug: true },
    where: { archivedAt: null },
  },
  sources: { select: { source: { select: { structure: true } } }, take: 1 },
} as const satisfies BrandDocumentInclude;

type DocumentRow = BrandDocument & {
  _count: { sources: number };
  organization: { domain: string | null };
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
    pages: filePages ?? (row._count.sources || null),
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
  const where = { archivedAt: null, organizationId: reader.organizationId };

  const [rows, total] = await Promise.all([
    prisma.brandDocument.findMany({
      include: DOCUMENT_INCLUDE,
      // Websites come first, as the enum lists them.
      orderBy: [{ isMain: "desc" }, { origin: "asc" }, { createdAt: "asc" }, { id: "asc" }],
      skip: getPageOffset(page),
      take: LIST_PAGE_SIZE,
      where,
    }),
    prisma.brandDocument.count({ where }),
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
    ? await prisma.brandDocument.findFirst({
        include: DOCUMENT_INCLUDE,
        where: { archivedAt: null, id: documentId, organizationId: reader.organizationId },
      })
    : null;

  if (!row) {
    return { status: "notFound" };
  }

  const findings = readFindings(row.findings);
  const main = findings && (await getMainLanguage(reader.organizationId));
  const page = toListPage(asked);
  const ofDocument = { brandDocuments: { some: { documentId } } };

  const [rows, total, lessons] = await Promise.all([
    prisma.source.findMany({
      orderBy: [{ title: "asc" }, { id: "asc" }],
      select: { id: true, title: true, url: true },
      skip: getPageOffset(page),
      take: LIST_PAGE_SIZE,
      where: ofDocument,
    }),
    prisma.source.count({ where: ofDocument }),
    prisma.lesson.count({
      where: {
        contentStatus: "completed",
        homeChapter: { homeCourse: { archivedAt: null } },
        organizationId: reader.organizationId,
        steps: { some: { ...CURRENT_STEPS, sources: { some: { source: ofDocument } } } },
      },
    }),
  ]);

  return {
    // Counted with the rows, since more may have been read since the document was.
    document: toSummary({ ...row, _count: { sources: total } }),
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

/** Reads an address again now instead of waiting for its week. A file has nothing to read again. */
export async function readDocumentAgain({
  documentId,
  organizationId: asked,
}: {
  documentId: string;
  organizationId?: string;
}): Promise<
  BrandRefusal | { status: "limited" } | { status: "subscriptionNeeded" } | { status: "started" }
> {
  const actor = await getBrandActor({ organizationId: asked, role: "member" });

  if (actor.status !== "ready") {
    return actor;
  }

  const { organizationId, userId } = actor;

  const stored = isUuid(documentId)
    ? await prisma.brandDocument.findFirst({ where: { id: documentId, organizationId } })
    : null;

  if (stored && isWebsite(stored) && !(await hasWebsiteSearchLeft(organizationId))) {
    return { status: "limited" };
  }

  if (!stored || !isWebsite(stored)) {
    const editor = await getSourceEditor({ organizationId: asked });

    if (editor.status !== "ready") {
      return editor;
    }
  }

  const started = isUuid(documentId)
    ? await prisma.$transaction(async (tx) => {
        if (!(await claimSetupUse(tx, { limit: "rereadsADay", organizationId }))) {
          return null;
        }

        const { count } = await tx.brandDocument.updateMany({
          data: { state: "owed" },
          where: {
            archivedAt: null,
            id: documentId,
            organizationId,
            origin: { not: "upload" },
            state: { in: ["failed", "ready"] },
          },
        });

        if (count > 0) {
          await oweFollowUps({
            db: tx,
            followUps: [{ input: { documentId }, kind: "readBrandDocument" }],
            userId,
          });
        }

        return tx.brandDocument.count({
          where: { archivedAt: null, id: documentId, organizationId, origin: { not: "upload" } },
        });
      })
    : 0;

  if (started === null) {
    return { status: "limited" };
  }

  revalidateCacheTags([brandTeamTag(organizationId)]);
  return started > 0 ? { status: "started" } : { status: "notFound" };
}

/** Uses a file without the pages that couldn't be read, which a person decides knowing which they are. */
export async function skipUnreadPages({
  documentId,
  organizationId: asked,
}: {
  documentId: string;
  organizationId?: string;
}): Promise<BrandRefusal | { status: "subscriptionNeeded" } | { status: "started" }> {
  const actor = await getSourceEditor({ organizationId: asked });

  if (actor.status !== "ready") {
    return actor;
  }

  const { organizationId, userId } = actor;

  const isStarted =
    isUuid(documentId) &&
    (await prisma.$transaction(async (tx) => {
      const { count } = await tx.brandDocument.updateMany({
        data: { state: "owed" },
        where: {
          archivedAt: null,
          id: documentId,
          organizationId,
          state: "failed",
          unreadPages: { isEmpty: false },
        },
      });

      if (count > 0) {
        await oweFollowUps({
          db: tx,
          followUps: [{ input: { documentId, skipUnread: true }, kind: "readBrandDocument" }],
          userId,
        });
      }

      return count > 0;
    }));

  revalidateCacheTags([brandTeamTag(organizationId)]);
  return { status: isStarted ? "started" : "notFound" };
}
