import "server-only";
import { del, put } from "@vercel/blob";
import { getPrivateBlobStore, isPrivateBlobStoreConfigured } from "@zoonk/utils/private-blob-store";
import {
  DOCX_CONTENT_TYPE,
  IMAGE_CONTENT_TYPES,
  PDF_CONTENT_TYPE,
  PPTX_CONTENT_TYPE,
} from "./source-contract";
import { readUploadedBlob } from "./upload-blob";

export const NATIVE_FILE_TYPES = new Set<string>([PDF_CONTENT_TYPE, ...IMAGE_CONTENT_TYPES]);
export const OFFICE_TYPES = new Set<string>([DOCX_CONTENT_TYPE, PPTX_CONTENT_TYPE]);

type CopiedSource = { contentHash: string; id: string };

function toPathname({ contentHash, id }: CopiedSource): string {
  return `public-sources/${id}/${contentHash}`;
}

/**
 * Publishers throttle bots, so a public file's bytes are kept once downloaded and each reading reads
 * them here instead of downloading the file again. A page is read as text and needs no copy. The copy
 * is named by the hash of what was downloaded, never by what the row holds when the write ends, so a
 * store or a freshness check racing this one can't label one edition's bytes as another's.
 */
export async function keepPublicFileCopy({
  download,
  previousHash,
  sourceId,
}: {
  download: { bytes: Uint8Array; contentHash: string; contentType: string };
  previousHash?: string;
  sourceId: string;
}): Promise<void> {
  const { bytes, contentHash, contentType } = download;
  const isFile = NATIVE_FILE_TYPES.has(contentType) || OFFICE_TYPES.has(contentType);

  if (!isFile || !isPrivateBlobStoreConfigured()) {
    return;
  }

  const store = getPrivateBlobStore();

  await put(toPathname({ contentHash, id: sourceId }), Buffer.from(bytes), {
    access: "private",
    addRandomSuffix: false,
    allowOverwrite: true,
    contentType,
    ...store,
  });

  if (previousHash && previousHash !== contentHash) {
    await del(toPathname({ contentHash: previousHash, id: sourceId }), store);
  }
}

export async function deletePublicFileCopy(source: CopiedSource): Promise<void> {
  if (isPrivateBlobStoreConfigured()) {
    await del(toPathname(source), getPrivateBlobStore());
  }
}

export async function readPublicFileCopy(source: CopiedSource) {
  return isPrivateBlobStoreConfigured() ? readUploadedBlob(toPathname(source)) : null;
}
