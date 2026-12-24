import "server-only";
import { type BrandDocument, type Filter, and, countRows, listOf, prisma } from "@zoonk/db";
import { isUuid } from "@zoonk/utils/uuid";
import { revalidateCacheTags } from "../../cache/revalidate-cache-tags";
import { brandTeamTag } from "../../cache/tags";
import { oweFollowUps } from "../../follow-ups/owe-follow-ups";
import { isCurrentStep } from "../../library/lessons/lesson-versions";
import { sourceStructureSchema } from "../../library/sources/source-contract";
import { type BrandRefusal, getBrandEditor } from "../_utils/brand-actor";
import { getBrandReader } from "../_utils/brand-reader";
import { LIST_PAGE_SIZE, countPages, getPageOffset, toListPage } from "../_utils/list-page";
import { type DocumentUse, toDocumentUse } from "./contract";

export type DocumentSummary = Pick<
  BrandDocument,
  "id" | "origin" | "pagesFound" | "problem" | "title" | "url"
> & {
  /** Pages read so far, or a file's own. Null while there are none. */
  pages: number | null;
  /** When it was last read whole, as an ISO instant. */
  readAt: string | null;
  reading: boolean;
  unreadPages: number[];
  use: DocumentUse;
};

const withPages = prisma.orm.public.BrandDocument.fragment((documents) =>
  documents.include("sources", (pages) =>
    pages.combine({
      first: pages
        .limit(1)
        .select("sourceId")
        .include("source", (source) => source.select("structure")),
      total: pages.count(),
    }),
  ),
);

type DocumentRow = BrandDocument & {
  sources: { first: { source: { structure: unknown } | null }[]; total: number };
};

function toSummary(row: DocumentRow): DocumentSummary {
  const file = row.origin === "upload" ? row.sources.first[0]?.source : null;
  const filePages = sourceStructureSchema.safeParse(file?.structure).data?.pages;

  const reading = row.state === "owed" || row.state === "reading";

  return {
    id: row.id,
    origin: row.origin,
    pages: filePages ?? (row.sources.total || null),
    pagesFound: row.pagesFound,
    problem: row.state === "failed" ? row.problem : null,
    readAt: row.readAt?.toISOString() ?? null,
    reading,
    // One that couldn't be read whole leaves the document as it was.
    title: (reading && row.replacementTitle) || row.title,
    unreadPages: listOf(row.unreadPages),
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
    prisma.orm.public.BrandDocument.where(where)
      .with(withPages)
      .orderBy([(document) => document.createdAt.asc(), (document) => document.id.asc()])
      .offset(getPageOffset(page))
      .limit(LIST_PAGE_SIZE)
      .all(),
    countRows(prisma.orm.public.BrandDocument.where(where)),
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
    ? await prisma.orm.public.BrandDocument.where({
        archivedAt: null,
        id: documentId,
        organizationId: reader.organizationId,
      })
        .with(withPages)
        .first()
    : null;

  if (!row) {
    return { status: "notFound" };
  }

  const page = toListPage(asked);
  const ofDocument: Filter<"Source"> = (source) => source.brandDocuments.some({ documentId });

  const [rows, total, lessons] = await Promise.all([
    prisma.orm.public.Source.where(ofDocument)
      .orderBy([(pageSource) => pageSource.title.asc(), (pageSource) => pageSource.id.asc()])
      .offset(getPageOffset(page))
      .limit(LIST_PAGE_SIZE)
      .select("id", "title", "url")
      .all(),
    countRows(prisma.orm.public.Source.where(ofDocument)),
    countRows(
      prisma.orm.public.Lesson.where((lesson, tools) =>
        and(
          lesson.contentStatus.eq("completed"),
          lesson.homeChapter.some((homeChapter) =>
            homeChapter.homeCourse.some((homeCourse) => homeCourse.archivedAt.isNull()),
          ),
          lesson.organizationId.eq(reader.organizationId),
          lesson.steps.some((step) =>
            and(
              isCurrentStep(step, tools),
              step.sources.some((source) => source.source.some(ofDocument)),
            ),
          ),
        ),
      ),
    ),
  ]);

  return {
    // Counted with the rows, since more may have been read since the document was.
    document: toSummary({ ...row, sources: { ...row.sources, total } }),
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
    ? await prisma.transaction(async (tx) => {
        const count = await tx.orm.public.BrandDocument.where((row) =>
          and(
            row.archivedAt.isNull(),
            row.id.eq(documentId),
            row.organizationId.eq(organizationId),
            row.origin.neq("upload"),
            row.state.in(["failed", "ready"]),
          ),
        ).updateAndCount({ state: "owed" });

        if (count > 0) {
          await oweFollowUps({
            db: tx,
            followUps: [{ input: { documentId }, kind: "readBrandDocument" }],
            userId,
          });
        }

        return countRows(
          tx.orm.public.BrandDocument.where((row) =>
            and(
              row.archivedAt.isNull(),
              row.id.eq(documentId),
              row.organizationId.eq(organizationId),
              row.origin.neq("upload"),
            ),
          ),
        );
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
    (await prisma.transaction(async (tx) => {
      const count = await tx.orm.public.BrandDocument.where({
        archivedAt: null,
        id: documentId,
        organizationId,
        state: "failed",
      })
        .where((document, { fns }) =>
          fns.raw`cardinality(${document.unreadPages}) > 0`.returns("pg/bool@1"),
        )
        .updateAndCount({ state: "owed" });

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
