import { isZipArchive, listArchiveNames } from "../../library/sources/_utils/archive-members";
import { type WorkFileEnding } from "./work-file-names";

type Found = WorkFileEnding | "image";

const at = (offset: number, text: string) => ({ offset, value: Buffer.from(text, "latin1") });

/** Where some say what they are, after their size. */
const BRAND = 4;
const RIFF_FORMAT = 8;

/** How each kind of file begins. A HEIC photo and a phone's recording share the box they come in. */
const STARTS: readonly { is: Found; parts: { offset: number; value: Buffer }[] }[] = [
  { is: "image", parts: [at(0, "\u00FF\u00D8\u00FF")] },
  { is: "image", parts: [at(0, "\u0089PNG\r\n\u001A\n")] },
  { is: "image", parts: [at(0, "GIF8")] },
  { is: "image", parts: [at(0, "RIFF"), at(RIFF_FORMAT, "WEBP")] },
  { is: "image", parts: [at(BRAND, "ftyphei")] },
  { is: "image", parts: [at(BRAND, "ftypmif1")] },
  { is: "image", parts: [at(BRAND, "ftypavif")] },
  { is: "m4a", parts: [at(BRAND, "ftyp")] },
  { is: "ogg", parts: [at(0, "OggS")] },
  { is: "weba", parts: [at(0, "\u001AE\u00DF\u00A3")] },
  { is: "pdf", parts: [at(0, "%PDF-")] },
];

const OFFICE_PARTS = [
  { ending: "docx", part: "word/document.xml" },
  { ending: "pptx", part: "ppt/presentation.xml" },
  { ending: "xlsx", part: "xl/workbook.xml" },
] as const;

/** An OpenDocument file says what it is in its first part, which is never packed. */
const ODT = "mimetypeapplication/vnd.oasis.opendocument.textPK";
const HEAD_BYTES = 200;

function findDocument(bytes: Buffer): Found | null {
  if (bytes.subarray(0, HEAD_BYTES).includes(ODT)) {
    return "odt";
  }

  try {
    const names = listArchiveNames(bytes);
    return OFFICE_PARTS.find(({ part }) => names.has(part))?.ending ?? null;
    // oxlint-disable-next-line zoonk/no-silent-catch -- The student is told this kind can't be handed in.
  } catch {
    // Not really a ZIP, or one that holds too much to look through.
    return null;
  }
}

/** Anything a keyboard doesn't make says it isn't text, in whatever encoding it was saved. */
// oxlint-disable-next-line eslint/no-control-regex -- Those are what it looks for.
const NOT_TEXT = /[\u0000-\u0008\u000E-\u001A\u001C-\u001F\u007F]/u;

/**
 * What a file is, from its own bytes: the ending to keep it under, `image` for one to draw again, or null for
 * what can't be handed in. What the browser says it is counts for nothing. Its name only tells a table from
 * a text, which are the same bytes.
 */
export function findEnding({ bytes, name }: { bytes: Uint8Array; name: string }): Found | null {
  const buffer = Buffer.from(bytes.buffer, bytes.byteOffset, bytes.byteLength);

  const start = STARTS.find(({ parts }) =>
    parts.every(({ offset, value }) =>
      buffer.subarray(offset, offset + value.length).equals(value),
    ),
  );

  if (start) {
    return start.is;
  }

  if (isZipArchive(bytes)) {
    return findDocument(buffer);
  }

  if (bytes.byteLength === 0 || NOT_TEXT.test(buffer.toString("latin1"))) {
    return null;
  }

  return name.toLowerCase().endsWith(".csv") ? "csv" : "txt";
}
