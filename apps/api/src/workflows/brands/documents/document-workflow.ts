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
import { underHold } from "../under-hold";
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
const WAITING: ReadingOutcome = { status: "waiting" };

type ScanReading = {
  pages: UploadPage[];
  /** Page numbers as a PDF reader counts them. */
  unreadPages: number[];
};

const NOTHING_SCANNED: ScanReading = { pages: [], unreadPages: [] };

/** The words of a scan's pages, which only an eye can read. */
async function readScan(scan: DocumentFile["scan"], holdId?: string): Promise<ScanReading> {
  const { failure, pages } = sortPages(await readPages(scan, holdId));

  if (failure) {
    await reportFromWorkflow("Reading a company's file failed", failure);
  }

  const whole = pages.filter((page) => !page.missingWriting);
  const wholeIndexes = new Set(whole.map((page) => page.index));

  return {
    pages: whole.map(({ index, text }) => ({ index, text })),
    unreadPages: scan.indices.filter((index) => !wholeIndexes.has(index)).map((index) => index + 1),
  };
}

async function finishReading({
  document,
  documentId,
  outcome,
  runId,
}: Reading & { outcome: ReadingOutcome }): Promise<boolean> {
  const isKept = await finishDocumentReadingStep({ documentId, outcome, runId });

  if (outcome.status !== "read" && document.origin === "upload" && document.url) {
    await discardUnreadFileStep({ documentId, pathname: document.url });
  }

  return isKept;
}

/** Nothing of a file is kept until every page is read or its company goes on without the rest, so a
 * policy never goes missing from lessons unnoticed because its page was blurry. */
async function saveReading({
  documentId,
  file,
  scan: { pages, unreadPages },
}: {
  documentId: string;
  file: DocumentFile;
  scan: ScanReading;
}): Promise<ReadingOutcome> {
  if (unreadPages.length > 0) {
    const hasOtherWords = [file.text, ...pages.map((page) => page.text)].some((text) =>
      hasWords(text),
    );

    return hasOtherWords ? { pagesRead: pages, status: "partlyRead", unreadPages } : UNREAD_FILE;
  }

  const hasText = await saveDocumentFileStep({ documentId, file, readings: pages });

  return hasText ? FILE_READ : UNREADABLE;
}

async function readOpenedFile(reading: Reading, file: DocumentFile): Promise<ReadingOutcome> {
  const { document, documentId } = reading;

  const finish = async (scan: ScanReading) => {
    const outcome = await saveReading({ documentId, file, scan });
    const isKept = await finishReading({ ...reading, outcome });

    return {
      hasPages:
        scan.pages.length > 0 &&
        (outcome.status === "read" || (outcome.status === "partlyRead" && isKept)),
      outcome,
    };
  };

  if (document.pagesRead || file.scan.indices.length === 0) {
    const { outcome } = await finish(
      document.pagesRead ? { pages: document.pagesRead, unreadPages: [] } : NOTHING_SCANNED,
    );

    return outcome;
  }

  const work = await holdScanStep(file);

  if (work.status === "full") {
    await finishReading({ ...reading, outcome: WAITING });
    return WAITING;
  }

  const holdId = work.status === "held" ? work.holdId : undefined;

  // The company pays for its pages once it has them: what was read is kept, and never read again.
  return underHold(holdId, async (onMade) => {
    const { hasPages, outcome } = await finish(await readScan(file.scan, holdId));

    if (hasPages) {
      onMade();
    }

    return outcome;
  });
}

async function readFile(reading: Reading): Promise<ReadingOutcome> {
  const opened = await openDocumentFileStep(reading.document);

  if (opened.status === "opened") {
    return readOpenedFile(reading, opened.file);
  }

  await finishReading({ ...reading, outcome: opened });
  return opened;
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

async function readAddress(reading: Reading): Promise<ReadingOutcome> {
  const { document, documentId, isAsked, runId } = reading;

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

async function read(reading: Reading): Promise<ReadingOutcome> {
  if (reading.document.origin === "upload") {
    return readFile(reading);
  }

  const outcome = await readAddress(reading);
  await finishReading({ ...reading, outcome });
  return outcome;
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
