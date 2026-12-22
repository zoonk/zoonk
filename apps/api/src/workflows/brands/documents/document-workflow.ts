import { type DocumentFile } from "@zoonk/core/brands/documents/document-file";
import {
  type DocumentToRead,
  type ReadingOutcome,
} from "@zoonk/core/brands/documents/document-reading";
import { getWorkflowMetadata } from "workflow";
import { waitForRunToken } from "../../_shared/run-token";
import { reportFromWorkflow } from "../../_shared/workflow-report";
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

export type DocumentReadingInput = { documentId: string };

export type DocumentReadingResult = { status: ReadingOutcome["status"] | "stopped" };

const FILE_READ: ReadingOutcome = { found: 1, gone: [], status: "read" };
const UNREADABLE: ReadingOutcome = { problem: "empty", status: "failed" };
const PAGES_UNREAD: ReadingOutcome = { problem: "pagesUnread", status: "failed" };
const NOT_FOUND: ReadingOutcome = { problem: "notFound", status: "failed" };

/** The words of a scan's pages, which the company pays to have read. Null while its limit is full. */
async function readScan(file: DocumentFile) {
  if (file.scan.indices.length === 0) {
    return { failure: null, pages: [] };
  }

  const work = await holdScanStep(file);

  if (work.status === "full") {
    return null;
  }

  const holdId = work.status === "held" ? work.holdId : undefined;

  try {
    return sortPages(await readPages(file.scan, holdId));
  } finally {
    if (holdId) {
      await settleHoldStep(holdId);
    }
  }
}

/** Nothing of a file is kept until every page is read, so a policy never goes missing from lessons
 * because its page was blurry. */
async function readFile({
  document,
  documentId,
}: DocumentReadingInput & { document: DocumentToRead }): Promise<ReadingOutcome> {
  const opened = await openDocumentFileStep(document);

  if (opened.status !== "opened") {
    return opened;
  }

  const { file } = opened;
  const scan = await readScan(file);

  if (!scan) {
    return { status: "waiting" };
  }

  if (scan.failure) {
    await reportFromWorkflow("Reading a company's file failed", scan.failure);
    return PAGES_UNREAD;
  }

  const hasText = await saveDocumentFileStep({ documentId, file, readings: scan.pages });

  return hasText ? FILE_READ : UNREADABLE;
}

function read({
  document,
  documentId,
}: DocumentReadingInput & { document: DocumentToRead }): Promise<ReadingOutcome> {
  return document.origin === "upload"
    ? readFile({ document, documentId })
    : readDocumentAddressStep({ document, documentId });
}

async function finishReading({
  document,
  documentId,
  outcome,
  runId,
}: Parameters<typeof finishDocumentReadingStep>[0] & { document: DocumentToRead }): Promise<void> {
  await finishDocumentReadingStep({ documentId, outcome, runId });

  if (outcome.status === "failed" && document.origin === "upload" && document.url) {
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
}: DocumentReadingInput): Promise<void> {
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
}: DocumentReadingInput): Promise<DocumentReadingResult> {
  "use workflow";

  const { workflowRunId: runId } = getWorkflowMetadata();
  await waitForDocument(documentId);
  const document = await startDocumentReadingStep({ documentId, runId });

  if (!document) {
    return { status: "stopped" };
  }

  try {
    const outcome = await read({ document, documentId });
    await finishReading({ document, documentId, outcome, runId });

    if (outcome.status === "read") {
      await checkChangedPages({ documentId, workflowRunId: runId });
    }

    return { status: outcome.status };
  } catch (error) {
    const outcome = document.origin === "upload" ? PAGES_UNREAD : NOT_FOUND;
    await finishReading({ document, documentId, outcome, runId });

    throw error;
  }
}
