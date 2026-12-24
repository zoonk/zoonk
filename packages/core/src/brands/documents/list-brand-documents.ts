import "server-only";
import { type BrandDocument, prisma } from "@zoonk/db";
import { isUuid } from "@zoonk/utils/uuid";
import { revalidateCacheTags } from "../../cache/revalidate-cache-tags";
import { brandTeamTag } from "../../cache/tags";
import { oweFollowUps } from "../../follow-ups/owe-follow-ups";
import { CURRENT_STEPS } from "../../library/lessons/lesson-versions";
import { sourceStructureSchema } from "../../library/sources/source-contract";
import { type BrandRefusal, getBrandEditor } from "../_utils/brand-actor";
import { getBrandReader } from "../_utils/brand-reader";
import { LIST_PAGE_SIZE, countPages, getPageOffset, toListPage } from "../_utils/list-page";
import { type DocumentUse, toDocumentUse } from "./contract";

export type DocumentSummary = Pick<
  BrandDocument,
  "id" | "origin" | "pagesFound" | "problem" | "title" | "unreadPages" | "url"
> & {
  /** Pages read so far, or a file's own. Null while there are none. */
  pages: number | null;
  /** When it was last read whole, as an ISO instant. */
  readAt: string | null;
  reading: boolean;
  use: DocumentUse;
};

const DOCUMENT_INCLUDE = {
  _count: { select: { sources: true } },
  sources: { select: { source: { select: { structure: true } } }, take: 1 },
} as const;

type DocumentRow = BrandDocument & {
  _count: { sources: number };
  sources: { source: { structure: unknown } }[];
};

function toSummary(row: DocumentRow): DocumentSummary {
  const file = row.origin === "upload" ? row.sources[0]?.source : null;
  const filePages = sourceStructureSchema.safeParse(file?.structure).data?.pages;

  const reading = row.state === "owed" || row.state === "reading";

  return {
    id: row.id,
    origin: row.origin,
    pages: filePages ?? (row._count.sources || null),
    pagesFound: row.pagesFound,
    problem: row.state === "failed" ? row.problem : null,
    readAt: row.readAt?.toISOString() ?? null,
    reading,
    // One that couldn't be read whole leaves the document as it was.
    title: (reading && row.replacementTitle) || row.title,
    unreadPages: row.unreadPages,
    url: row.origin === "upload" ? null : row.url,
    use: toDocumentUse(row),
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
      orderBy: [{ createdAt: "asc" }, { id: "asc" }],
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
}): Promise<BrandRefusal | { status: "subscriptionNeeded" } | { status: "started" }> {
  const actor = await getBrandEditor({ organizationId: asked, role: "member" });

  if (actor.status !== "ready") {
    return actor;
  }

  const { organizationId, userId } = actor;

  const started = isUuid(documentId)
    ? await prisma.$transaction(async (tx) => {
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
  const actor = await getBrandEditor({ organizationId: asked, role: "member" });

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
