"use server";

import { publishBrandChanges } from "@zoonk/core/brands/changes/publish-brand-changes";
import {
  addDocumentAddress,
  addDocumentFile,
  createDocumentUpload,
} from "@zoonk/core/brands/documents/add-brand-document";
import { readDocumentAgain } from "@zoonk/core/brands/documents/list-brand-documents";
import { refresh } from "next/cache";

const MAX_FILE_NAME = 200;

/** The company comes from the page's own address, never from the browser. */
export async function createDocumentUploadAction(fileName: string) {
  const result = await createDocumentUpload({ fileName: fileName.slice(0, MAX_FILE_NAME) });
  return result.status === "ready" ? result.upload : null;
}

export async function addDocumentFileAction(input: unknown) {
  return addDocumentFile({ input });
}

export async function addDocumentAddressAction(input: unknown) {
  return addDocumentAddress({ input });
}

export async function readDocumentAgainAction(documentId: string) {
  const { status } = await readDocumentAgain({ documentId });
  refresh();
  return { status };
}

export async function removeDocumentAction(id: string) {
  const { status } = await publishBrandChanges({
    input: { fixes: [{ changes: [{ archive: true, id, model: "BrandDocument" }] }] },
  });

  return { status };
}
