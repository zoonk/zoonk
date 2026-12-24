"use server";

import { toPublishAnswer } from "@zoonk/core/brands/changes/publish-answer";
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
import { type Unchecked } from "@zoonk/utils/unchecked";
import { isUuid } from "@zoonk/utils/uuid";
import { refresh } from "next/cache";
import { z } from "zod";

const MAX_FILE_NAME = 200;

/** The company comes from the page's own address, never from the browser. */
export async function createDocumentUploadAction(fileName: Unchecked<string>) {
  if (typeof fileName !== "string") {
    return null;
  }

  const result = await createDocumentUpload({ fileName: fileName.slice(0, MAX_FILE_NAME) });
  return result.status === "ready" ? result.upload : null;
}

export async function addDocumentFileAction(input: unknown) {
  return addDocumentFile({ input });
}

export async function addDocumentAddressAction(input: unknown) {
  return addDocumentAddress({ input });
}

export async function readDocumentAgainAction(documentId: Unchecked<string>) {
  if (!isUuid(documentId)) {
    return { status: "notFound" as const };
  }

  const { status } = await readDocumentAgain({ documentId });
  return { status };
}

export async function skipUnreadPagesAction(documentId: Unchecked<string>) {
  if (!isUuid(documentId)) {
    return { status: "notFound" as const };
  }

  const { status } = await skipUnreadPages({ documentId });
  return { status };
}

/** Puts what a website brought on the page, or leaves it all out when `products` is empty. */
export async function takeFindingsAction(
  input: Unchecked<{ id: string; takeFindings: { products: string[]; revision: string } }>,
) {
  const change = { ...z.looseObject({}).parse(input), model: "BrandDocument" };

  const answer = toPublishAnswer(
    await publishBrandChanges({ input: { fixes: [{ changes: [change] }] } }),
  );

  // Read again since, so there's something else to choose from.
  if (answer.status === "changed" || answer.status === "invalid") {
    refresh();
  }

  return answer;
}

/** `removed` only once nothing new can be written from it. */
export async function removeDocumentAction(id: Unchecked<string>) {
  const result = await publishBrandChanges({
    input: { fixes: [{ changes: [{ archive: true, id, model: "BrandDocument" }] }] },
  });

  const isRemoved =
    result.status === "published" && result.fixes.every((fix) => fix.status === "applied");

  return { status: isRemoved ? ("removed" as const) : ("failed" as const) };
}
