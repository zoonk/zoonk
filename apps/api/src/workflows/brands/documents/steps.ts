import {
  type ChangedPage,
  listChangedPages,
  listDocumentsOwingChecks,
  loadChangedPage,
  recordFailedPageCheck,
} from "@zoonk/core/brands/documents/changed-pages";
import {
  discardUnreadFile,
  holdScan,
  openDocumentFile,
  saveDocumentFile,
} from "@zoonk/core/brands/documents/document-file";
import {
  finishDocumentReading,
  listDueDocuments,
  startDocumentReading,
} from "@zoonk/core/brands/documents/document-reading";
import { findLessonsToRewrite } from "@zoonk/core/brands/documents/find-lessons-to-rewrite";
import { proposeDocumentRewrites } from "@zoonk/core/brands/documents/propose-rewrites";
import { readDocumentAddress } from "@zoonk/core/brands/documents/read-document-address";

export async function startDocumentReadingStep(input: Parameters<typeof startDocumentReading>[0]) {
  "use step";
  return startDocumentReading(input);
}

export async function readDocumentAddressStep(input: Parameters<typeof readDocumentAddress>[0]) {
  "use step";
  return readDocumentAddress(input);
}

export async function openDocumentFileStep(input: Parameters<typeof openDocumentFile>[0]) {
  "use step";
  return openDocumentFile(input);
}

export async function holdScanStep(file: Parameters<typeof holdScan>[0]) {
  "use step";
  return holdScan(file);
}

export async function saveDocumentFileStep(input: Parameters<typeof saveDocumentFile>[0]) {
  "use step";
  return saveDocumentFile(input);
}

export async function discardUnreadFileStep(input: Parameters<typeof discardUnreadFile>[0]) {
  "use step";
  return discardUnreadFile(input);
}

export async function finishDocumentReadingStep(
  input: Parameters<typeof finishDocumentReading>[0],
) {
  "use step";
  return finishDocumentReading(input);
}

export async function listChangedPagesStep(documentId: string) {
  "use step";
  return listChangedPages(documentId);
}

export async function listDocumentsOwingChecksStep(): Promise<string[]> {
  "use step";
  return listDocumentsOwingChecks();
}

export async function loadChangedPageStep(sourceId: string): Promise<ChangedPage | null> {
  "use step";
  return loadChangedPage(sourceId);
}

export async function findLessonsToRewriteStep(input: Parameters<typeof findLessonsToRewrite>[0]) {
  "use step";
  return findLessonsToRewrite(input);
}

export async function proposeDocumentRewritesStep(
  input: Parameters<typeof proposeDocumentRewrites>[0],
) {
  "use step";
  return proposeDocumentRewrites(input);
}

export async function recordFailedPageCheckStep(
  input: Parameters<typeof recordFailedPageCheck>[0],
) {
  "use step";
  return recordFailedPageCheck(input);
}

export async function listDueDocumentsStep(): Promise<string[]> {
  "use step";
  return listDueDocuments();
}
