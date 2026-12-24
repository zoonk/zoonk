"use client";

import { addAddressAction, addFileAction, openUploadAction } from "@/lib/actions/document-actions";
import {
  MAX_SOURCE_UPLOAD_BYTES,
  SOURCE_UPLOAD_CONTENT_TYPES,
  isSourceUploadContentType,
} from "@zoonk/core/library/sources/source-limits";
import { type TeamsAnswer } from "@zoonk/core/teams/access/teams-answer";
import { showErrorToast } from "@zoonk/ui/components/toast";
import { useExtracted } from "next-intl";

/** Some systems know a Markdown file by its ending alone. */
export const ACCEPTED_FILES = [...SOURCE_UPLOAD_CONTENT_TYPES, ".md"].join(",");

type Added = TeamsAnswer<{ documentId: string }>;

const FAILED = { status: "notFound" } as const;

/** Sends a file to our private storage and has it read. `replaces` is the document it takes the place of. */
export async function sendFile({
  company,
  file,
  replaces,
}: {
  company: string;
  file: File;
  replaces?: string;
}): Promise<Added> {
  const place = await openUploadAction(company, file.name);

  if (!place) {
    return FAILED;
  }

  const stored = await fetch(place.url, { body: file, headers: place.headers, method: "PUT" });

  return stored.ok
    ? addFileAction(company, { fileName: file.name, pathname: place.pathname, replaces })
    : FAILED;
}

export function sendAddress({ company, url }: { company: string; url: string }): Promise<Added> {
  return addAddressAction(company, { url });
}

/** The files we can read, out of the ones somebody dropped or chose. Says so about the rest. */
export function useReadableFiles() {
  const t = useExtracted();

  return function takeReadable(files: readonly File[]): File[] {
    // Some systems give a file no type. Storage checks what it gets either way.
    const readable = files.filter(
      (file) =>
        file.size <= MAX_SOURCE_UPLOAD_BYTES &&
        (!file.type || isSourceUploadContentType(file.type)),
    );

    if (readable.length < files.length) {
      showErrorToast(t("Use a PDF, Word, PowerPoint, text or image file up to 20 MB."));
    }

    return readable;
  };
}
