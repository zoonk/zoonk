"use client";

import {
  addDocumentAddressAction,
  addDocumentFileAction,
  createDocumentUploadAction,
} from "@/lib/dashboard/document-actions";
import { type DocumentUse } from "@zoonk/core/brands/documents/contract";
import {
  MAX_SOURCE_UPLOAD_BYTES,
  isSourceUploadContentType,
} from "@zoonk/core/library/sources/source-limits";

export type FileMaterial = { file: File; kind: "file" };

export type Material = FileMaterial | { kind: "address"; url: string };

/** Some systems give a Markdown file no type; storage checks what it gets either way. */
export function isReadableFile(file: File): boolean {
  return (
    file.size <= MAX_SOURCE_UPLOAD_BYTES && (!file.type || isSourceUploadContentType(file.type))
  );
}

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

  const { upload } = answer;
  const stored = await fetch(upload.url, { body: file, headers: upload.headers, method: "PUT" });

  return stored.ok
    ? addDocumentFileAction({ documentId, fileName: file.name, pathname: upload.pathname, use })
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
