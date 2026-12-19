import { mkdir } from "node:fs/promises";
import { homedir } from "node:os";
import path from "node:path";
import { hash } from "@/lib/comparisons/identity";
import { readOptionalText, writeBytes } from "@/lib/comparisons/storage";
import { readPublicPdfPage, withPageReadings } from "@zoonk/core/library/sources/read-upload-pages";

const DIRECTORY = path.join(homedir(), ".local", "share", "zoonk", "exam-documents", "pages");
const PAGES_AT_ONCE = 8;

/** Runs of a case load their documents at once, so each page is read by one of them. */
const reading = new Map<string, Promise<string>>();

async function readNewPage({
  bytes,
  file,
  index,
}: {
  bytes: Uint8Array;
  file: string;
  index: number;
}) {
  const saved = await readOptionalText(file);

  if (saved !== null) {
    return saved;
  }

  // PDF.js takes ownership of the bytes it opens and refuses a Buffer, so each page gets a copy.
  const text = await readPublicPdfPage({ bytes: new Uint8Array(bytes), index });

  if (text === null) {
    throw new Error(`Page ${index + 1} of a scanned PDF couldn't be drawn`);
  }

  await mkdir(DIRECTORY, { mode: 0o700, recursive: true });
  await writeBytes(file, text);
  return text;
}

function readPage(page: { bytes: Uint8Array; file: string; index: number }): Promise<string> {
  const started = reading.get(page.file) ?? readNewPage(page);
  reading.set(page.file, started);
  return started;
}

/**
 * The app reads a public PDF's scanned pages into its text before any reading, so a case reads the
 * same text. Each page is read once per file and kept beside the pinned documents.
 */
export async function withScannedPages({
  bytes,
  indices,
  text,
}: {
  bytes: Uint8Array;
  indices: readonly number[];
  text: string | null;
}): Promise<string> {
  const key = hash(bytes);
  const pages: { index: number; text: string }[] = [];

  for (let start = 0; start < indices.length; start += PAGES_AT_ONCE) {
    const batch = indices.slice(start, start + PAGES_AT_ONCE);

    // oxlint-disable-next-line no-await-in-loop -- Each batch holds its pages' images; a few at once bound memory.
    const read = await Promise.all(
      batch.map(async (index) => ({
        index,
        text: await readPage({ bytes, file: path.join(DIRECTORY, `${key}-${index}.txt`), index }),
      })),
    );

    pages.push(...read);
  }

  return withPageReadings({ pages, text });
}
