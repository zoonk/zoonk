import { type DocumentFile } from "@zoonk/core/brands/documents/document-file";
import {
  type DocumentToRead,
  type ReadingOutcome,
} from "@zoonk/core/brands/documents/document-reading";
import { getWorkflowMetadata } from "workflow";
import { waitForRunToken } from "../../_shared/run-token";
import { readPages } from "../../research/read-upload-workflow";
import { holdCompanyWorkStep, settleHoldStep } from "../steps/hold-steps";
import {
  finishDocumentReadingStep,
  openDocumentFileStep,
  readDocumentAddressStep,
  saveDocumentFileStep,
  startDocumentReadingStep,
} from "./steps";

export type DocumentReadingInput = {
  documentId: string;
  /** A file someone just sent, in place of the document's address. */
  pathname?: string;
};

export type DocumentReadingResult = { status: "failed" | "read" | "stopped" };

const FILE_READ: ReadingOutcome = { found: 1, gone: [], status: "read" };
const UNREADABLE: ReadingOutcome = { problem: "empty", status: "failed" };

/** What transcribing one scanned page costs us. */
const PAGE_MICROS = 600;

/** The words of a scan's pages, which the company pays to have read. */
async function readScan({
  file: { contentHash, scan },
  documentId,
  organizationId,
}: {
  documentId: string;
  file: DocumentFile;
  organizationId: string;
}) {
  if (scan.indices.length === 0) {
    return [];
  }

  const holdId = await holdCompanyWorkStep({
    costMicros: scan.indices.length * PAGE_MICROS,
    id: `document:${documentId}:${contentHash}`,
    organizationId,
  });

  try {
    const pages = await readPages(scan, holdId ?? undefined);
    return pages.flatMap((page) => (page.status === "fulfilled" ? [page.value] : []));
  } finally {
    if (holdId) {
      await settleHoldStep(holdId);
    }
  }
}

async function readFile({
  documentId,
  organizationId,
  pathname,
}: {
  documentId: string;
  organizationId: string;
  pathname: string;
}): Promise<ReadingOutcome> {
  const opened = await openDocumentFileStep({ documentId, pathname });

  if (opened.status !== "opened") {
    return opened;
  }

  const { file } = opened;
  const readings = await readScan({ documentId, file, organizationId });
  const hasText = await saveDocumentFileStep({ documentId, file, readings });

  return hasText ? FILE_READ : UNREADABLE;
}

function read({
  document,
  documentId,
  pathname,
}: DocumentReadingInput & { document: DocumentToRead }): Promise<ReadingOutcome> {
  return pathname
    ? readFile({ documentId, organizationId: document.organizationId, pathname })
    : readDocumentAddressStep({ document, documentId });
}

/**
 * Reads one of a company's documents: every page of its address, or the file just sent. Only what
 * changed is written, and reading costs no model call unless a file has pages only an eye can read.
 * One reading at a time, so a file sent again while the first is read ends up as the one kept.
 */
export async function brandDocumentWorkflow({
  documentId,
  pathname,
}: DocumentReadingInput): Promise<DocumentReadingResult> {
  "use workflow";

  const { workflowRunId: runId } = getWorkflowMetadata();
  await waitForRunToken(`brand-document-turn:${documentId}`);
  const document = await startDocumentReadingStep({ documentId, runId });

  if (!document) {
    return { status: "stopped" };
  }

  try {
    const outcome = await read({ document, documentId, pathname });
    await finishDocumentReadingStep({ documentId, outcome, runId });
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
