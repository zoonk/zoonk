import "server-only";
import { get } from "@vercel/blob";
import { getPrivateBlobStore } from "@zoonk/utils/private-blob-store";
import { type OwnFile } from "./read-own-file";

type FoundFile = Exclude<OwnFile, { status: "unauthorized" }>;

/**
 * Internal: whoever calls it checked that this file may be opened. A matching ETag answers `notModified`
 * without downloading.
 */
export async function servePrivateFile({
  ifNoneMatch,
  pathname,
}: {
  ifNoneMatch: string | null;
  pathname: string;
}): Promise<FoundFile> {
  const result = await get(pathname, {
    access: "private",
    ifNoneMatch: ifNoneMatch ?? undefined,
    ...getPrivateBlobStore(),
  });

  if (!result) {
    return { status: "notFound" };
  }

  if (result.stream === null) {
    return { etag: result.blob.etag, status: "notModified" };
  }

  const { contentType, etag } = result.blob;
  return { contentType, etag, status: "ready", stream: result.stream };
}
