import "server-only";
import { DbNull, prisma } from "@zoonk/db";
import { type BrandDocumentOrigin, type BrandDocumentProblem } from "@zoonk/db/enums";
import { MS_PER_DAY, MS_PER_WEEK } from "@zoonk/utils/date";
import { type PageReading, pageReadingsSchema } from "../../library/sources/_utils/page-readings";
import { findBrandSubscription } from "../sites/subscription";
import { listPaidDocuments } from "./_utils/paid-documents";

export const NOTHING_UNREAD = { pagesRead: DbNull, unreadPages: [] };
export const NO_REPLACEMENT = { replacementTitle: null, replacementUrl: null } as const;

export type DocumentToRead = {
  /** The addresses its last reading kept. */
  known: string[];
  organizationId: string;
  origin: BrandDocumentOrigin;
  /** What its company chose to use, without the pages that couldn't be read. */
  pagesRead: PageReading[] | null;
  /** The newest file's, when one waits to take the document's place. */
  title: string;
  url: string | null;
};

/**
 * Internal workflow bridge: the run holds the document's token, so it's the only one reading it.
 * Null when the company took the document out or stopped paying.
 */
export async function startDocumentReading({
  documentId,
  runId,
  skipUnread = false,
}: {
  documentId: string;
  runId: string;
  skipUnread?: boolean;
}): Promise<DocumentToRead | null> {
  const document = await prisma.brandDocument.findFirst({
    include: { sources: { select: { source: { select: { url: true } } } } },
    where: { archivedAt: null, id: documentId, organization: { brandSite: { removedAt: null } } },
  });

  if (!document || !(await findBrandSubscription({ organizationId: document.organizationId }))) {
    return null;
  }

  const { origin, pagesRead, replacementTitle, replacementUrl, title, url } =
    await prisma.brandDocument.update({
      data: { nextReadAt: new Date(Date.now() + MS_PER_DAY), runId, state: "reading" },
      where: { id: documentId },
    });

  return {
    known: document.sources.flatMap(({ source }) => source.url ?? []),
    organizationId: document.organizationId,
    origin,
    pagesRead: skipUnread ? pageReadingsSchema.nullable().parse(pagesRead) : null,
    title: replacementTitle ?? title,
    url: replacementUrl ?? url,
  };
}

export type ReadingOutcome =
  /** `gone` are addresses that don't exist anymore, and `found` how many pages it has in all. */
  | { found: number; gone: string[]; status: "read" }
  | { problem: BrandDocumentProblem; status: "failed" }
  /** Some of a file's pages, by number, and what the others say. */
  | { pagesRead: PageReading[]; status: "partlyRead"; unreadPages: number[] }
  /** The company's limit is full, so the next sweep tries again. */
  | { status: "waiting" };

function toState(outcome: ReadingOutcome, now: Date) {
  switch (outcome.status) {
    case "read":
      return { problem: null, readAt: now, state: "ready" as const, ...NOTHING_UNREAD };
    case "failed":
      return {
        problem: outcome.problem,
        state: "failed" as const,
        ...NOTHING_UNREAD,
        ...NO_REPLACEMENT,
      };
    // The file stays, since its company may use it without those pages.
    case "partlyRead":
      return {
        pagesRead: outcome.pagesRead,
        problem: "pagesUnread" as const,
        state: "failed" as const,
        unreadPages: outcome.unreadPages,
      };
    case "waiting":
      return { state: "owed" as const };
    default:
      return outcome satisfies never;
  }
}

/**
 * Internal workflow bridge. A reading that failed keeps every page, and the next one tries again. One
 * whose file was replaced while it read no longer holds the document, so it settles nothing.
 */
export async function finishDocumentReading({
  documentId,
  outcome,
  runId,
}: {
  documentId: string;
  outcome: ReadingOutcome;
  runId: string;
}): Promise<void> {
  const now = new Date();

  await prisma.$transaction(async (tx) => {
    const { count: owned } = await tx.brandDocument.updateMany({
      data: { ...toState(outcome, now), runId: null },
      where: { id: documentId, runId },
    });

    if (owned === 0) {
      return;
    }

    if (outcome.status === "read" && outcome.gone.length > 0) {
      await tx.brandDocumentSource.deleteMany({
        where: { documentId, source: { url: { in: outcome.gone } } },
      });
    }

    if (outcome.status === "waiting") {
      return;
    }

    const document = await tx.brandDocument.findUniqueOrThrow({
      select: { _count: { select: { sources: true } }, origin: true },
      where: { id: documentId },
    });

    const kept = document._count.sources;
    const found = outcome.status === "read" && outcome.found > kept ? outcome.found : null;

    await tx.brandDocument.update({
      data: {
        nextReadAt: document.origin === "upload" ? null : new Date(now.getTime() + MS_PER_WEEK),
        ...(outcome.status === "read" && { pagesFound: found }),
      },
      where: { id: documentId },
    });
  });
}

/**
 * Internal bridge for the daily sweep: every address whose week is up, and any document still waiting
 * to be read. Each attempt moves its date on, so one that keeps waiting lets the others go first.
 */
export function listDueDocuments(now = new Date()): Promise<string[]> {
  return listPaidDocuments({
    orderBy: [{ nextReadAt: { nulls: "first", sort: "asc" } }, { id: "asc" }],
    where: { OR: [{ nextReadAt: { lte: now } }, { state: { in: ["owed", "reading"] } }] },
  });
}
