import "server-only";
import { db, eq, foundRow, matching, tables } from "@zoonk/db";
import { type BrandDocumentOrigin, type BrandDocumentProblem } from "@zoonk/db/enums";
import { MS_PER_DAY, MS_PER_WEEK } from "@zoonk/utils/date";
import { toRegistrableDomain } from "../../library/products/registrable-domain";
import { type PageReading, pageReadingsSchema } from "../../library/sources/_utils/page-readings";
import { SETUP_LIMITS, isInSetup } from "../_utils/setup";
import { isOwnWebsite } from "../websites/own-websites";
import { countSources } from "./_utils/count-sources";
import { listPaidDocuments } from "./_utils/paid-documents";
import { isReadingCompany } from "./_utils/reading-companies";
import { MAX_DOCUMENT_PAGES, isWebsite } from "./contract";

export const NOTHING_UNREAD = { pagesRead: null, unreadPages: [] };
export const NO_REPLACEMENT = { replacementTitle: null, replacementUrl: null } as const;

export type DocumentToRead = {
  /** The addresses its last reading kept. */
  known: string[];
  /** An address for customers, which can be a website of the company's own. */
  isWebsite: boolean;
  /**
   * How much of it is read: whole for a company that pays, and again each week, a good part while one
   * sets up its academy, and otherwise nothing past a website's first pages (0), as for a website
   * nobody showed is the one's that sets up.
   */
  maxPages: number;
  /** The domain it has to stay on, since it speaks for the company. Null for any other address. */
  ownDomain: string | null;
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
 * Null when the company took the document out, its file was read already, or its academy is live
 * without a plan and it isn't a website.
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
  const document = await db.query.brandDocuments.findFirst({
    where: {
      // Two asks for one file read it once: reading a scan costs, and the file is as it was. Going on
      // without the pages that couldn't be read reads nothing again.
      ...(!skipUnread && {
        OR: [{ origin: { ne: "upload" } }, { state: { in: ["owed", "reading"] } }],
      }),
      archivedAt: { isNull: true },
      id: documentId,
      organization: { OR: [{ kind: "teams" }, { brandSite: { removedAt: { isNull: true } } }] },
    },
    with: {
      organization: { columns: { domain: true } },
      sources: { columns: {}, with: { source: { columns: { url: true } } } },
    },
  });

  const isSite = document !== undefined && isWebsite(document);

  const isOwn =
    document !== undefined &&
    isOwnWebsite({ domain: document.organization.domain, website: document });

  const setupPages =
    document && (isOwn || !isSite) && (await isInSetup(document.organizationId))
      ? SETUP_LIMITS.pages
      : 0;

  const isPaying = document !== undefined && (await isReadingCompany(document.organizationId));
  const maxPages = isPaying ? MAX_DOCUMENT_PAGES : setupPages;

  if (!document || (maxPages === 0 && !isSite)) {
    return null;
  }

  const { origin, pagesRead, replacementTitle, replacementUrl, title, url } = foundRow(
    await db
      .update(tables.brandDocuments)
      .set({ nextReadAt: new Date(Date.now() + MS_PER_DAY), runId, state: "reading" })
      .where(eq(tables.brandDocuments.id, documentId))
      .returning(),
  );

  return {
    isWebsite: isSite,
    known: document.sources.flatMap(({ source }) => source.url ?? []),
    maxPages,
    organizationId: document.organizationId,
    origin,
    ownDomain: isSite && url && isOwn ? toRegistrableDomain(url) : null,
    pagesRead: skipUnread ? pageReadingsSchema.nullable().parse(pagesRead) : null,
    title: replacementTitle ?? title,
    url: replacementUrl ?? url,
  };
}

export type ReadingOutcome =
  /** `gone` are addresses that don't exist anymore, and `found` how many pages it has in all. */
  | { found: number; gone: string[]; status: "read" }
  /** Only a website's first pages. The rest waits for the company to pay for its page. */
  | { status: "started" }
  /** Nothing was read, and it waits the same way. */
  | { status: "skipped" }
  | { problem: BrandDocumentProblem; status: "failed" }
  /** Some of a file's pages, by number, and what the others say. */
  | { pagesRead: PageReading[]; status: "partlyRead"; unreadPages: number[] }
  /** The company's limit is full, so the next sweep tries again. */
  | { status: "waiting" };

function toState(outcome: ReadingOutcome, now: Date) {
  switch (outcome.status) {
    case "read":
    case "started":
      return { problem: null, readAt: now, state: "ready" as const, ...NOTHING_UNREAD };
    case "skipped":
      return { problem: null, state: "ready" as const, ...NOTHING_UNREAD };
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

/** One that only started is due as soon as its company pays, since the sweep reads only theirs. */
function toNextReading({
  now,
  origin,
  outcome,
}: {
  now: Date;
  origin: BrandDocumentOrigin;
  outcome: ReadingOutcome;
}): Date | null {
  if (origin === "upload") {
    return null;
  }

  return outcome.status === "started" || outcome.status === "skipped"
    ? now
    : new Date(now.getTime() + MS_PER_WEEK);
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
}): Promise<boolean> {
  const now = new Date();

  return db.transaction(async (tx) => {
    const owned =
      (
        await tx
          .update(tables.brandDocuments)
          .set({ ...toState(outcome, now), runId: null })
          .where(matching.brandDocuments({ id: documentId, runId }))
      ).rowCount ?? 0;

    if (owned === 0) {
      return false;
    }

    if (outcome.status === "read" && outcome.gone.length > 0) {
      await tx
        .delete(tables.brandDocumentSources)
        .where(
          matching.brandDocumentSources({ documentId, source: { url: { in: [...outcome.gone] } } }),
        );
    }

    if (outcome.status === "waiting") {
      return true;
    }

    const { kept, origin } = foundRow(
      await tx.query.brandDocuments.findFirst({
        columns: { origin: true },
        extras: { kept: countSources },
        where: { id: documentId },
      }),
    );

    const found = outcome.status === "read" && outcome.found > kept ? outcome.found : null;

    foundRow(
      await tx
        .update(tables.brandDocuments)
        .set({
          nextReadAt: toNextReading({ now, origin, outcome }),
          ...(outcome.status === "read" && { pagesFound: found }),
        })
        .where(eq(tables.brandDocuments.id, documentId))
        .returning({ id: tables.brandDocuments.id }),
    );

    return true;
  });
}

/**
 * Internal bridge for the daily sweep: every address whose week is up, and any document still waiting
 * to be read. Each attempt moves its date on, so one that keeps waiting lets the others go first.
 */
export function listDueDocuments(now = new Date()): Promise<string[]> {
  return listPaidDocuments({
    orderBy: (row, { asc, sql }) => [sql`${row.nextReadAt} asc nulls first`, asc(row.id)],
    where: { OR: [{ nextReadAt: { lte: now } }, { state: { in: ["owed", "reading"] } }] },
  });
}
