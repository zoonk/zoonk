"use client";

import { isReadableUpload } from "@zoonk/core/library/sources/source-limits";
import { showErrorToast } from "@zoonk/ui/components/toast";
import { useExtracted } from "next-intl";

/** The files we can read, out of those someone dropped or chose. Says so about the rest. */
export function useReadableFiles() {
  const t = useExtracted();

  return function takeReadable(files: readonly File[]): File[] {
    const readable = files.filter((file) => isReadableUpload(file));

    if (readable.length < files.length) {
      showErrorToast(t("Use a PDF, Word, PowerPoint, text or image file up to 20 MB."));
    }

    return readable;
  };
}
