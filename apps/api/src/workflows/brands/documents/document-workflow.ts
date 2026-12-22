import { type DocumentFile } from "@zoonk/core/brands/documents/document-file";
import {
  type DocumentToRead,
  type ReadingOutcome,
} from "@zoonk/core/brands/documents/document-reading";
import { getWorkflowMetadata } from "workflow";
import { waitForRunToken } from "../../_shared/run-token";
import { readPages } from "../../research/read-upload-workflow";
import { settleHoldStep } from "../steps/hold-steps";
import { checkChangedPages } from "./check-changed-pages";
import {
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

/** The words of a scan's pages, which the company pays to have read. Null while its limit is full. */
async function readScan(file: DocumentFile) {
  if (file.scan.indices.length === 0) {
    return [];
  }

  const work = await holdScanStep(file);

  if (work.status === "full") {
    return null;
  }

  const holdId = work.status === "held" ? work.holdId : undefined;

  try {
    const pages = await readPages(file.scan, holdId);
    return pages.flatMap((page) => (page.status === "fulfilled" ? [page.value] : []));
  } finally {
    if (holdId) {
      await settleHoldStep(holdId);
    }
  }
}

async function readFile(documentId: string): Promise<ReadingOutcome> {
  const opened = await openDocumentFileStep(documentId);

  if (opened.status !== "opened") {
    return opened;
  }

  const { file } = opened;
  const readings = await readScan(file);

  if (!readings) {
    return { status: "waiting" };
  }

  const hasText = await saveDocumentFileStep({ documentId, file, readings });

  return hasText ? FILE_READ : UNREADABLE;
}

function read({
  document,
  documentId,
}: DocumentReadingInput & { document: DocumentToRead }): Promise<ReadingOutcome> {
  return document.origin === "upload"
    ? readFile(documentId)
    : readDocumentAddressStep({ document, documentId });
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
  await waitForRunToken(`brand-document-turn:${documentId}`);
  const document = await startDocumentReadingStep({ documentId, runId });

  if (!document) {
    return { status: "stopped" };
  }

  try {
    const outcome = await read({ document, documentId });
    await finishDocumentReadingStep({ documentId, outcome, runId });

    if (outcome.status === "read") {
      await checkChangedPages({ documentId, workflowRunId: runId });
    }

    return { status: outcome.status };
  } catch (error) {
    await finishDocumentReadingStep({
      documentId,
      outcome: { problem: "notFound", status: "failed" },
      runId,
    });

    throw error;
  }
}
