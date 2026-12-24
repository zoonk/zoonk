import "server-only";
import { get } from "@vercel/blob";
import { getPrivateBlobStore } from "@zoonk/utils/private-blob-store";
import { getPrivateBlobPathname } from "@zoonk/utils/user-blobs";

export type StoredFile = { data: Uint8Array; mediaType: string };

const DEFAULT_MEDIA_TYPE = "application/octet-stream";

/** Reads one by its path in the private store, which no address opens. */
export async function readPrivateFile(pathname: string): Promise<StoredFile> {
  const result = await get(pathname, {
    access: "private",
    useCache: false,
    ...getPrivateBlobStore(),
  });

  if (!result?.stream) {
    throw new Error(`The stored file ${pathname} couldn't be read.`);
  }

  return {
    data: new Uint8Array(await new Response(result.stream).arrayBuffer()),
    mediaType: result.blob.contentType,
  };
}

async function readPublicFile(url: string): Promise<StoredFile> {
  const response = await fetch(url);

  if (!response.ok) {
    throw new Error(`The stored file ${url} couldn't be read (${response.status}).`);
  }

  return {
    data: new Uint8Array(await response.arrayBuffer()),
    mediaType: response.headers.get("content-type") ?? DEFAULT_MEDIA_TYPE,
  };
}

/** Reads a picture or clip we stored, private or public. Throws on unreadable files so the workflow step retries. */
export async function readStoredFile({ url }: { url: string }): Promise<StoredFile> {
  const pathname = getPrivateBlobPathname(url);
  return pathname ? readPrivateFile(pathname) : readPublicFile(url);
}
