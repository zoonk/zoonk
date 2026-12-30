import "server-only";
import { transcribeMaterial } from "@zoonk/ai/tasks/material/transcribe-material";
import { safeAsync } from "@zoonk/utils/error";
import { logWarning } from "@zoonk/utils/logger";
import { withPageReadings } from "../../library/sources/_utils/page-readings";
import { parseDocument } from "../../library/sources/parse-document";
import { renderPdfPage } from "../../library/sources/render-pdf-page";
import { DOCX_CONTENT_TYPE, PDF_CONTENT_TYPE } from "../../library/sources/source-limits";
import { hasWords } from "../../library/sources/source-read-status";
import { type UploadedBlob } from "../../library/sources/upload-blob";

const CV_CONTENT_TYPES = new Set([DOCX_CONTENT_TYPE, PDF_CONTENT_TYPE]);

/** The longest CVs, such as a researcher's, say what matters well before this. */
const MAX_CV_CHARACTERS = 60_000;

/** A scanned CV is a page or two. */
const MAX_SCANNED_PAGES = 4;

async function transcribeCvPage({
  bytes,
  index,
  userId,
}: {
  bytes: Uint8Array;
  index: number;
  userId: string;
}) {
  const image = await renderPdfPage({ bytes: new Uint8Array(bytes), index });

  if (!image) {
    return [];
  }

  const { data } = await transcribeMaterial({
    analytics: { contentScope: "personal", distinctId: userId },
    image,
  });

  return [{ index, text: data.text }];
}

/** The words of a CV, scanned pages read too. Null for a file that has none we can read. */
export async function openCv({
  blob,
  userId,
}: {
  blob: UploadedBlob;
  userId: string;
}): Promise<string | null> {
  if (!CV_CONTENT_TYPES.has(blob.contentType)) {
    return null;
  }

  const { data: parsed, error } = await safeAsync(() =>
    parseDocument({
      bytes: new Uint8Array(blob.bytes),
      contentType: blob.contentType,
      forUpload: true,
    }),
  );

  if (error) {
    logWarning("A CV couldn't be opened", error.name);
    return null;
  }

  const scanned = hasWords(parsed.text)
    ? []
    : (parsed.visualPages ?? []).slice(0, MAX_SCANNED_PAGES);

  const pages = await Promise.all(
    scanned.map((index) => transcribeCvPage({ bytes: blob.bytes, index, userId })),
  );

  const text = withPageReadings({ pages: pages.flat(), text: parsed.text });
  return hasWords(text) ? text.slice(0, MAX_CV_CHARACTERS) : null;
}
