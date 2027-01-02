"use client";

import {
  addDocumentAddressAction,
  addDocumentFileAction,
  createDocumentUploadAction,
} from "@/lib/dashboard/document-actions";
import { type DocumentUse } from "@zoonk/core/brands/documents/contract";
import { sendToStorage } from "@zoonk/utils/send-to-storage";

export type Material = { file: File; kind: "file" } | { kind: "address"; url: string };

async function sendFile({
  documentId,
  file,
  use,
}: {
  documentId?: string;
  file: File;
  use: DocumentUse;
}) {
  const answer = await createDocumentUploadAction(file.name);

  if (answer.status !== "ready") {
    return { status: answer.status };
  }

  const pathname = await sendToStorage({ file, place: answer.upload });

  return pathname
    ? addDocumentFileAction({ documentId, fileName: file.name, pathname, use })
    : { status: "failed" as const };
}

/** `documentId` is the file's document when a newer one takes its place. */
export async function sendDocument({
  documentId,
  material,
  use,
}: {
  documentId?: string;
  material: Material;
  use: DocumentUse;
}) {
  return material.kind === "file"
    ? sendFile({ documentId, file: material.file, use })
    : addDocumentAddressAction({ url: material.url, use });
}
