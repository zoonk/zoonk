import {
  CSV_CONTENT_TYPE,
  DOCX_CONTENT_TYPE,
  PDF_CONTENT_TYPE,
  PPTX_CONTENT_TYPE,
} from "../../library/sources/source-limits";

export const MOST_FILES = 10;

const BYTES_IN_A_MB = 1024 * 1024;
/** What a request to our own server may carry. */
export const MAX_WORK_FILE_MB = 4;
export const MAX_WORK_FILE_BYTES = MAX_WORK_FILE_MB * BYTES_IN_A_MB;

export type WorkFileKind = "file" | "photo" | "voice";

const PHOTO_TYPE = "image/webp";

/** What each ending is served as. Nothing here can run in a browser. */
const TYPES = {
  csv: CSV_CONTENT_TYPE,
  docx: DOCX_CONTENT_TYPE,
  m4a: "audio/mp4",
  odt: "application/vnd.oasis.opendocument.text",
  ogg: "audio/ogg",
  pdf: PDF_CONTENT_TYPE,
  pptx: PPTX_CONTENT_TYPE,
  txt: "text/plain",
  weba: "audio/webm",
  webp: PHOTO_TYPE,
  xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
} as const;

export type WorkFileEnding = keyof typeof TYPES;

function isEnding(value: string): value is WorkFileEnding {
  return Object.hasOwn(TYPES, value);
}

export const WORK_FILE_ENDINGS: readonly WorkFileEnding[] = Object.keys(TYPES).filter((name) =>
  isEnding(name),
);

const TYPE_OF: ReadonlyMap<string, string> = new Map(Object.entries(TYPES));

const DOCUMENT_ENDINGS = ["csv", "docx", "odt", "pdf", "pptx", "txt", "xlsx"] as const;

/** For a file field, which offers only what can be handed in. */
export const WORK_DOCUMENTS = DOCUMENT_ENDINGS.map((ending) => `.${ending}`).join(",");

function getEnding(name: string): string {
  return name.split(".").at(-1)?.toLowerCase() ?? "";
}

export function getWorkFileType(name: string): string | null {
  return TYPE_OF.get(getEnding(name)) ?? null;
}

export function getWorkFileKind(name: string): WorkFileKind {
  const type = getWorkFileType(name);

  if (type === PHOTO_TYPE) {
    return "photo";
  }

  return type?.startsWith("audio/") ? "voice" : "file";
}
