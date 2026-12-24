"use server";

import { publishBrandChanges } from "@zoonk/core/brands/changes/publish-brand-changes";
import {
  addDocumentAddress,
  addDocumentFile,
  createDocumentUpload,
} from "@zoonk/core/brands/documents/add-brand-document";
import {
  readDocumentAgain,
  skipUnreadPages,
} from "@zoonk/core/brands/documents/list-brand-documents";
import { showChange } from "@zoonk/core/cache/show-change";
import { type Unchecked } from "@zoonk/utils/unchecked";
import { isUuid } from "@zoonk/utils/uuid";

const MAX_FILE_NAME = 200;

/** The company comes from the page's own address, never from the browser. */
export async function createDocumentUploadAction(fileName: Unchecked<string>) {
  if (typeof fileName !== "string") {
    return null;
  }

  const result = await createDocumentUpload({ fileName: fileName.slice(0, MAX_FILE_NAME) });
  return result.status === "ready" ? result.upload : null;
}

function refreshWhenAdded<Answer extends { status: string }>(answer: Answer): Answer {
  if (answer.status === "added") {
    showChange();
  }

  return answer;
}

export async function addDocumentFileAction(input: unknown) {
  return refreshWhenAdded(await addDocumentFile({ input }));
}

export async function addDocumentAddressAction(input: unknown) {
  return refreshWhenAdded(await addDocumentAddress({ input }));
}

export async function readDocumentAgainAction(documentId: Unchecked<string>) {
  if (!isUuid(documentId)) {
    return { status: "notFound" as const };
  }

  const { status } = await readDocumentAgain({ documentId });
  showChange();
  return { status };
}

export async function skipUnreadPagesAction(documentId: Unchecked<string>) {
  if (!isUuid(documentId)) {
    return { status: "notFound" as const };
  }

  const { status } = await skipUnreadPages({ documentId });
  showChange();
  return { status };
}

/** `removed` only once nothing new can be written from it. */
export async function removeDocumentAction(id: Unchecked<string>) {
  const result = await publishBrandChanges({
    input: { fixes: [{ changes: [{ archive: true, id, model: "BrandDocument" }] }] },
  });

  const isRemoved =
    result.status === "published" && result.fixes.every((fix) => fix.status === "applied");

  if (isRemoved) {
    showChange();
  }

  return { status: isRemoved ? ("removed" as const) : ("failed" as const) };
}
