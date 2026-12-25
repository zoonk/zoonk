export const MAX_PASTED_TEXT_LENGTH = 200_000;

export const MAX_LINK_LENGTH = 2000;

const BYTES_PER_MB = 1024 * 1024;
export const MAX_SKETCH_PHOTO_BYTES = 2 * BYTES_PER_MB;

/** The 20 MB limit accommodates the lowest inline-file limit among the upload-reading models. */
const MAX_UPLOAD_SIZE_MB = 20;
export const MAX_SOURCE_UPLOAD_BYTES = MAX_UPLOAD_SIZE_MB * BYTES_PER_MB;

export const DOCX_CONTENT_TYPE =
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document";

export const PPTX_CONTENT_TYPE =
  "application/vnd.openxmlformats-officedocument.presentationml.presentation";

export const PDF_CONTENT_TYPE = "application/pdf";

export const CSV_CONTENT_TYPE = "text/csv";

export const TEXT_CONTENT_TYPES = ["text/plain", "text/markdown", CSV_CONTENT_TYPE] as const;

export const IMAGE_CONTENT_TYPES = ["image/jpeg", "image/png", "image/webp"] as const;

export const SOURCE_UPLOAD_CONTENT_TYPES = [
  PDF_CONTENT_TYPE,
  DOCX_CONTENT_TYPE,
  PPTX_CONTENT_TYPE,
  ...TEXT_CONTENT_TYPES,
  ...IMAGE_CONTENT_TYPES,
] as const;

/** For a file picker. Some systems know a file by its ending alone. */
export const SOURCE_UPLOAD_ACCEPT =
  ".pdf,.docx,.pptx,.txt,.md,.csv,.jpg,.jpeg,.png,.webp,application/pdf,text/plain,text/markdown,text/csv,image/jpeg,image/png,image/webp";

const FILE_ENDINGS: ReadonlyMap<string, string> = new Map([
  [CSV_CONTENT_TYPE, ".csv"],
  [DOCX_CONTENT_TYPE, ".docx"],
  [PDF_CONTENT_TYPE, ".pdf"],
  [PPTX_CONTENT_TYPE, ".pptx"],
]);

/** An upload's title drops its file's ending; its owner knows the file by the whole name. */
export function toFileName({
  mimeType,
  title,
}: {
  mimeType: string | null;
  title: string;
}): string {
  const ending = FILE_ENDINGS.get(mimeType ?? "") ?? "";
  return !title || title.toLowerCase().endsWith(ending) ? title : `${title}${ending}`;
}

export type SourceUploadContentType = (typeof SOURCE_UPLOAD_CONTENT_TYPES)[number];

export function isSourceUploadContentType(value: string): value is SourceUploadContentType {
  return SOURCE_UPLOAD_CONTENT_TYPES.some((contentType) => contentType === value);
}

/** Some systems give a file no type. Storage checks what it gets either way. */
export function isReadableUpload({ size, type }: { size: number; type: string }): boolean {
  return size <= MAX_SOURCE_UPLOAD_BYTES && (!type || isSourceUploadContentType(type));
}
