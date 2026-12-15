import { mkdir, readFile } from "node:fs/promises";
import { homedir } from "node:os";
import path from "node:path";
import { hash } from "@/lib/comparisons/identity";
import { digest } from "@/lib/comparisons/schemas";
import { writeBytes } from "@/lib/comparisons/storage";
import { type FetchedDocument, fetchDocument } from "@zoonk/core/library/sources/fetch-document";
import { parseDocument } from "@zoonk/core/library/sources/parse-document";
import { PDF_CONTENT_TYPE } from "@zoonk/core/library/sources/source-contract";
import { safeAsync } from "@zoonk/utils/error";

export type DocumentPin = { format: "pdf" | "page"; sha256: string };

async function download({ format, url }: { format: DocumentPin["format"]; url: string }) {
  const fetched = await fetchDocument(url);

  if (format === "pdf" && fetched.contentType === PDF_CONTENT_TYPE) {
    return Buffer.from(fetched.bytes);
  }

  if (format === "page" && fetched.contentType === "text/html") {
    const parsed = await parseDocument(fetched);

    if (parsed.text && parsed.images.length === 0) {
      return Buffer.from(parsed.text);
    }
  }

  throw new Error(
    `Expected a ${format} at ${url}, received ${fetched.contentType} from ${fetched.url}`,
  );
}

/** Pin what the model sees: a PDF attachment or the full page text without dynamic HTML. */
export async function fetchPinnedDocument({
  pin,
  url,
}: {
  pin: DocumentPin;
  url: string;
}): Promise<FetchedDocument> {
  const directory = path.join(homedir(), ".local", "share", "zoonk", "exam-documents");
  const file = path.join(directory, digest.parse(pin.sha256));
  const { data: saved, error } = await safeAsync(() => readFile(file));

  if (error && !("code" in error && error.code === "ENOENT")) {
    throw error;
  }

  const bytes = saved ?? (await download({ format: pin.format, url }));

  if (hash(bytes) !== pin.sha256) {
    throw new Error(`Wrong edition for ${url}. Restore the verified ${pin.format} at ${file}.`);
  }

  if (!saved) {
    await mkdir(directory, { mode: 0o700, recursive: true });
    await writeBytes(file, bytes);
  }

  return {
    bytes,
    charset: pin.format === "pdf" ? null : "utf8",
    contentType: pin.format === "pdf" ? PDF_CONTENT_TYPE : "text/plain",
    url,
  };
}
