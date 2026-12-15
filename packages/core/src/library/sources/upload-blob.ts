import "server-only";
import { del, get, put, setTtl } from "@vercel/blob";
import { getPrivateBlobStore } from "@zoonk/utils/private-blob-store";
import { normalizeContentType } from "@zoonk/utils/upload";
import { getSourceUploadPathname } from "@zoonk/utils/user-blobs";
import { MAX_SOURCE_UPLOAD_BYTES, PDF_CONTENT_TYPE } from "./source-contract";

const UPLOAD_ACCESS = "private";

export type UploadedBlob = { bytes: Uint8Array; contentType: string; url: string };

export async function readUploadedBlob(urlOrPathname: string): Promise<UploadedBlob | null> {
  const result = await get(urlOrPathname, {
    access: UPLOAD_ACCESS,
    useCache: false,
    ...getPrivateBlobStore(),
  });

  // A 304 has no stream; uploads are read without a cached copy, so it never applies.
  if (!result?.stream || result.blob.size > MAX_SOURCE_UPLOAD_BYTES) {
    return null;
  }

  const bytes = new Uint8Array(await new Response(result.stream).arrayBuffer());

  return {
    bytes,
    contentType: normalizeContentType(result.blob.contentType),
    url: result.blob.url,
  };
}

export async function keepUploadedBlob(url: string): Promise<void> {
  await setTtl(url, { ttlDays: null, ...getPrivateBlobStore() });
}

export async function deleteUploadedBlob(url: string): Promise<void> {
  await del(url, getPrivateBlobStore());
}

/** The reader needs the exact download even when the publisher changes it before the next step. */
export async function stagePdf({ bytes, userId }: { bytes: Uint8Array; userId?: string }) {
  const pathname = userId
    ? getSourceUploadPathname({ fileName: "linked.pdf", userId })
    : `public-scans/${crypto.randomUUID()}.pdf`;

  const blob = await put(pathname, Buffer.from(bytes), {
    access: UPLOAD_ACCESS,
    addRandomSuffix: false,
    contentType: PDF_CONTENT_TYPE,
    ttlDays: 1,
    ...getPrivateBlobStore(),
  });

  return blob.url;
}
