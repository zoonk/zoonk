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

/** A source's copy is named by the content its row records, so a reader never gets another edition. */
function toPathname({ contentHash, id }: CopiedSource): string {
  return `public-sources/${id}/${contentHash}`;
}

/**
 * Publishers throttle bots, so a public file's bytes are kept once downloaded and each reading reads
 * them here instead of downloading the file again. A page is read as text and needs no copy.
 */
export async function keepPublicFileCopy({
  bytes,
  contentType,
  previousHash,
  source,
}: {
  bytes: Uint8Array;
  contentType: string;
  previousHash?: string;
  source: CopiedSource;
}): Promise<void> {
  const isFile = NATIVE_FILE_TYPES.has(contentType) || OFFICE_TYPES.has(contentType);

  if (!isFile || !isPrivateBlobStoreConfigured()) {
    return;
  }

  const store = getPrivateBlobStore();

  await put(toPathname(source), Buffer.from(bytes), {
    access: "private",
    addRandomSuffix: false,
    allowOverwrite: true,
    contentType,
    ...store,
  });

  if (previousHash && previousHash !== source.contentHash) {
    await del(toPathname({ contentHash: previousHash, id: source.id }), store);
  }
}

export async function readPublicFileCopy(source: CopiedSource) {
  return isPrivateBlobStoreConfigured() ? readUploadedBlob(toPathname(source)) : null;
}
