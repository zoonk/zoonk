import "server-only";
import { type Source, prisma } from "@zoonk/db";
import { safeAsync } from "@zoonk/utils/error";
import { PermanentDocumentError, fetchDocument } from "./fetch-document";
import { followSourceRedirects } from "./own-sources";
import { type DocumentImage, hashDocument, isCutText, parseDocument } from "./parse-document";
import { MAX_VISUAL_PAGES } from "./pdf-image-pages";
import { NATIVE_FILE_TYPES, OFFICE_TYPES, readPublicFileCopy } from "./public-file-copy";
import { SOURCE_READ_VERSION, sourceStructureSchema } from "./source-contract";
import { PDF_CONTENT_TYPE } from "./source-limits";
import { readUploadedBlob } from "./upload-blob";

export type SourceDocument = {
  contentHash: string;
  file: { data: Uint8Array; mediaType: string } | null;
  id: string;
  images: DocumentImage[];
  official: boolean;
  publisher: string | null;
  text: string | null;
  title: string;
  url: string | null;
};

/**
 * Models get a file's bytes, never its address: publishers refuse many providers' downloads, and
 * some provider routes take no URLs. A public file is read from the copy kept when it was
 * downloaded. Older exam PDFs without a copy keep their saved reading, since the publisher could
 * now serve a different edition.
 */
async function readSourceFile(source: Source): Promise<Uint8Array | null> {
  const { blobUrl, mimeType, url } = source;

  if (blobUrl) {
    const blob = await readUploadedBlob(blobUrl);
    return blob?.bytes ?? null;
  }

  if (!url) {
    return null;
  }

  const copy = await readPublicFileCopy(source);

  if (copy) {
    return copy.contentType === mimeType ? copy.bytes : null;
  }

  if (
    source.visibility === "public" &&
    mimeType === PDF_CONTENT_TYPE &&
    source.readVersion < SOURCE_READ_VERSION &&
    sourceStructureSchema.safeParse(source.structure).data?.topic === "exam"
  ) {
    return null;
  }

  const { data: fetched, error } = await safeAsync(() => fetchDocument(url));

  if (error && !(error instanceof PermanentDocumentError)) {
    throw error;
  }

  if (!fetched || fetched.contentType !== mimeType) {
    return null;
  }

  if (
    source.visibility === "public" &&
    sourceStructureSchema.safeParse(source.structure).data?.visualPages &&
    hashDocument({ bytes: fetched.bytes, text: null }) !== source.contentHash
  ) {
    return null;
  }

  return fetched.bytes;
}

function needsPdfFile(source: Source): boolean {
  const structure = sourceStructureSchema.safeParse(source.structure).data;

  return (
    structure?.mixedPdf === true ||
    (source.visibility === "public" &&
      structure?.visualPages?.length === MAX_VISUAL_PAGES &&
      (structure.pages ?? 0) > MAX_VISUAL_PAGES)
  );
}

export function canCheckUploadVisibility(
  source: Pick<Source, "kind" | "readState" | "visibility">,
): boolean {
  return source.kind === "upload" && source.visibility === "private" && source.readState === null;
}

export async function loadUploadForVisibility({
  ownerId,
  sourceId,
}: {
  ownerId: string;
  sourceId: string;
}) {
  const source = await prisma.orm.public.Source.where({ id: sourceId, ownerId }).first();

  return source && canCheckUploadVisibility(source)
    ? toSourceDocument({ preferText: false, source })
    : null;
}

async function loadSourceFiles({ preferText, source }: { preferText: boolean; source: Source }) {
  const mediaType = source.mimeType ?? "";

  const keepFile = needsPdfFile(source);

  if (
    !keepFile &&
    ((source.visibility === "private" && source.readState !== null) ||
      (preferText && source.hasReadableText && source.readState !== "failed"))
  ) {
    return { file: null, images: [] };
  }

  if (!keepFile && mediaType === PDF_CONTENT_TYPE && isCutText(source.extractedText)) {
    return { file: null, images: [] };
  }

  const bytes =
    NATIVE_FILE_TYPES.has(mediaType) || OFFICE_TYPES.has(mediaType)
      ? await readSourceFile(source)
      : null;

  if (!bytes) {
    return { file: null, images: [] };
  }

  if (NATIVE_FILE_TYPES.has(mediaType)) {
    return { file: { data: bytes, mediaType }, images: [] };
  }

  const parsed = await parseDocument({ bytes, contentType: mediaType });

  return { file: null, images: parsed.images };
}

async function toSourceDocument({
  preferText,
  source,
}: {
  preferText: boolean;
  source: Source;
}): Promise<SourceDocument> {
  const { file, images } = await loadSourceFiles({ preferText, source });

  return {
    contentHash: source.contentHash,
    file,
    id: source.id,
    images,
    official: source.kind === "official",
    publisher: source.publisher,
    text: source.extractedText,
    title: source.title,
    url: source.url,
  };
}

/**
 * Internal: callers must authorize access to the source ids before reading private files.
 * `preferText` keeps the file when the text misses pages in a mixed or capped scan.
 */
export async function loadSourceDocuments(
  sentIds: string[],
  { preferText = false }: { preferText?: boolean } = {},
): Promise<SourceDocument[]> {
  const sourceIds = await followSourceRedirects(sentIds);
  const sources = await prisma.orm.public.Source.where((row) => row.id.in(sourceIds)).all();
  const byId = new Map(sources.map((source) => [source.id, source]));

  const ordered = sourceIds
    .map((sourceId) => byId.get(sourceId))
    .filter((source) => source !== undefined);

  return Promise.all(ordered.map((source) => toSourceDocument({ preferText, source })));
}
