import { type DocumentFile } from "@zoonk/core/brands/documents/document-file";
import {
  type DocumentToRead,
  type ReadingOutcome,
} from "@zoonk/core/brands/documents/document-reading";
import { type UploadPage } from "@zoonk/core/library/sources/read-upload-pages";
import { hasWords } from "@zoonk/core/library/sources/source-read-status";
import { getWorkflowMetadata } from "workflow";
import { waitForRunToken } from "../../_shared/run-token";
import { reportFromWorkflow, settle } from "../../_shared/workflow-report";
import { readPages, sortPages } from "../../research/read-upload-workflow";
import { settleHoldStep } from "../steps/hold-steps";
import { checkChangedPages } from "./check-changed-pages";
import {
  discardUnreadFileStep,
  finishDocumentReadingStep,
  holdScanStep,
  openDocumentFileStep,
  readDocumentAddressStep,
  saveDocumentFileStep,
  startDocumentReadingStep,
} from "./steps";
import { findWebsiteProductsStep, readWebsitePagesStep, saveFindingsStep } from "./website-steps";

export type DocumentReadingInput = {
  documentId: string;
  /** Someone asked for it, so a website's new products are looked for too, not each week by itself. */
  isAsked?: boolean;
  skipUnread?: boolean;
};

type Reading = Pick<DocumentReadingInput, "documentId" | "isAsked"> & {
  document: DocumentToRead;
  runId: string;
};

export type DocumentReadingResult = { status: ReadingOutcome["status"] | "stopped" };

const FILE_READ: ReadingOutcome = { found: 1, gone: [], status: "read" };
const UNREADABLE: ReadingOutcome = { problem: "empty", status: "failed" };
const UNREAD_FILE: ReadingOutcome = { problem: "pagesUnread", status: "failed" };
const NOT_FOUND: ReadingOutcome = { problem: "notFound", status: "failed" };

type ScanReading = {
  pages: UploadPage[];
  /** Page numbers as a PDF reader counts them. */
  unreadPages: number[];
};

/** The words of a scan's pages, which the company pays to have read. Null while its limit is full. */
async function readScan(file: DocumentFile): Promise<ScanReading | null> {
  const { indices } = file.scan;

  if (indices.length === 0) {
    return { pages: [], unreadPages: [] };
  }

  const work = await holdScanStep(file);

  if (work.status === "full") {
    return null;
  }

  const holdId = work.status === "held" ? work.holdId : undefined;

  try {
    const { failure, pages } = sortPages(await readPages(file.scan, holdId));

    if (failure) {
      await reportFromWorkflow("Reading a company's file failed", failure);
    }

    const whole = pages.filter((page) => !page.missingWriting);
    const wholeIndexes = new Set(whole.map((page) => page.index));

    return {
      pages: whole.map(({ index, text }) => ({ index, text })),
      unreadPages: indices.filter((index) => !wholeIndexes.has(index)).map((index) => index + 1),
    };
  } finally {
    if (holdId) {
      await settleHoldStep(holdId);
    }
  }
}

/** Nothing of a file is kept until every page is read or its company goes on without the rest, so a
 * policy never goes missing from lessons unnoticed because its page was blurry. */
async function readFile({
  document,
  documentId,
}: DocumentReadingInput & { document: DocumentToRead }): Promise<ReadingOutcome> {
  const opened = await openDocumentFileStep(document);

  if (opened.status !== "opened") {
    return opened;
  }

  const { file } = opened;

  const scan = document.pagesRead
    ? { pages: document.pagesRead, unreadPages: [] }
    : await readScan(file);

  if (!scan) {
    return { status: "waiting" };
  }

  const { pages, unreadPages } = scan;

  if (unreadPages.length > 0) {
    const hasOtherWords = [file.text, ...pages.map((page) => page.text)].some((text) =>
      hasWords(text),
    );

    return hasOtherWords ? { pagesRead: pages, status: "partlyRead", unreadPages } : UNREAD_FILE;
  }

  const hasText = await saveDocumentFileStep({ documentId, file, readings: pages });

  return hasText ? FILE_READ : UNREADABLE;
}

type Website = Awaited<ReturnType<typeof readWebsitePagesStep>>;

/** What became of a website nothing is read of past its first pages. */
function toFirstPages(website: Website): ReadingOutcome {
  if (website.status === "failed") {
    const problem = website.problem === "unavailable" ? "notFound" : website.problem;
    return { problem, status: "failed" };
  }

  return { status: website.status === "read" ? "started" : "skipped" };
}

/** The products a website's first pages show, which a person who just added it waits for. */
async function findProducts({
  documentId,
  runId,
  website,
}: Pick<Reading, "documentId" | "runId"> & { website: Website | null }): Promise<void> {
  if (website?.status === "read") {
    const products = await findWebsiteProductsStep({ documentId, read: website.pages, runId });
    await saveFindingsStep({ documentId, products, runId });
  }
}

async function read({ document, documentId, isAsked, runId }: Reading): Promise<ReadingOutcome> {
  if (document.origin === "upload") {
    return readFile({ document, documentId });
  }

  const website =
    document.isWebsite && (isAsked || document.maxPages === 0)
      ? await readWebsitePagesStep({ documentId, runId })
      : null;

  // A website's first pages can show it's the company's, which opens the rest of it.
  const open =
    document.maxPages === 0 && website?.status === "read"
      ? await startDocumentReadingStep({ documentId, runId })
      : document;

  if (!open || open.maxPages === 0) {
    await findProducts({ documentId, runId, website });
    return website ? toFirstPages(website) : NOT_FOUND;
  }

  // A search for products that fails never keeps a company from using its own pages.
  const [whole] = await Promise.all([
    readDocumentAddressStep({ document: open, documentId, runId }),
    settle("websiteProducts", [findProducts({ documentId, runId, website })]),
  ]);

  return whole;
}

async function finishReading({
  document,
  documentId,
  outcome,
  runId,
}: Parameters<typeof finishDocumentReadingStep>[0] & { document: DocumentToRead }): Promise<void> {
  await finishDocumentReadingStep({ documentId, outcome, runId });

  if (outcome.status !== "read" && document.origin === "upload" && document.url) {
    await discardUnreadFileStep({ documentId, pathname: document.url });
  }
}

/** A document has one run at a time, so no change is checked twice. */
function waitForDocument(documentId: string): Promise<boolean> {
  return waitForRunToken(`brand-document-turn:${documentId}`);
}

/**
 * Checks what an earlier reading saved and never had checked, from the saved text: the file or address
 * isn't read, or paid for, again.
 */
export async function brandDocumentCheckWorkflow({
  documentId,
}: Pick<DocumentReadingInput, "documentId">): Promise<void> {
  "use workflow";

  const { workflowRunId } = getWorkflowMetadata();

  if (await waitForDocument(documentId)) {
    await checkChangedPages({ documentId, workflowRunId });
  }
}

/**
 * Reads one of a company's documents: every page of its address, or its file. Only what
 * changed is written, and reading costs no model call unless a file has pages only an eye can read.
 * One reading at a time, so a file sent again while the first is read ends up as the one kept.
 */
export async function brandDocumentWorkflow({
  documentId,
  isAsked,
  skipUnread,
}: DocumentReadingInput): Promise<DocumentReadingResult> {
  "use workflow";

  const { workflowRunId: runId } = getWorkflowMetadata();
  await waitForDocument(documentId);
  const document = await startDocumentReadingStep({ documentId, runId, skipUnread });

  if (!document) {
    return { status: "stopped" };
  }

  try {
    const outcome = await read({ document, documentId, isAsked, runId });
    await finishReading({ document, documentId, outcome, runId });

    if (outcome.status === "read") {
      await checkChangedPages({ documentId, workflowRunId: runId });
    }

    return { status: outcome.status };
  } catch (error) {
    const outcome = document.origin === "upload" ? UNREAD_FILE : NOT_FOUND;
    await finishReading({ document, documentId, outcome, runId });

    throw error;
  }
}
