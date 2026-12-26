"use client";

import { SOURCE_UPLOAD_CONTENT_TYPES } from "@zoonk/core/library/sources/source-limits";
import { showErrorToast } from "@zoonk/ui/components/toast";
import { useExtracted } from "next-intl";
import { type FileMaterial, isReadableFile } from "./send-document";

export const ACCEPTED = [...SOURCE_UPLOAD_CONTENT_TYPES, ".md"].join(",");

/** The files we can read, out of those someone dropped or chose. Says so about the rest. */
export function useReadableFiles() {
  const t = useExtracted();

  return function toMaterials(files: readonly File[]): FileMaterial[] {
    const readable = files.filter((file) => isReadableFile(file));

    if (readable.length < files.length) {
      showErrorToast(t("Use a PDF, Word, PowerPoint, text or image file up to 20 MB."));
    }

    return readable.map((file) => ({ file, kind: "file" }));
  };
}
