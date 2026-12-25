import "server-only";
import { get } from "@vercel/blob";
import { getPrivateBlobStore } from "@zoonk/utils/private-blob-store";

export type PrivateFile =
  | { status: "notFound" }
  | { etag: string; status: "notModified" }
  | { contentType: string; etag: string; status: "ready"; stream: ReadableStream<Uint8Array> };

/** Internal: the caller decides first who may open the file. */
export async function readPrivateFile({
  file,
  ifNoneMatch,
}: {
  file: string;
  ifNoneMatch: string | null;
}): Promise<PrivateFile> {
  const result = await get(file, {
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

  return {
    contentType: result.blob.contentType,
    etag: result.blob.etag,
    status: "ready",
    stream: result.stream,
  };
}
