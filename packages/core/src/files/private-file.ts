import "server-only";
import { get } from "@vercel/blob";
import { mediaResponse } from "@zoonk/utils/media-response";
import { getPrivateBlobStore } from "@zoonk/utils/private-blob-store";

export type PrivateFile =
  | { status: "notFound" }
  | { etag: string; status: "notModified" }
  | { contentType: string; etag: string; status: "ready"; stream: ReadableStream<Uint8Array> };

/** Private files may be cached only by the browser, which must revalidate with the reader's session. */
const PRIVATE_CACHE_CONTROL = "private, no-cache";

/** A file of our private storage, for whoever the caller already let read it. */
export async function readPrivateFile({
  ifNoneMatch,
  pathname,
}: {
  ifNoneMatch: string | null;
  pathname: string;
}): Promise<PrivateFile> {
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

  return {
    contentType: result.blob.contentType,
    etag: result.blob.etag,
    status: "ready",
    stream: result.stream,
  };
}

/** `range` is the request's `Range` header, which a media element sends to play a clip. */
export function toPrivateFileResponse({
  file,
  range,
}: {
  file: Exclude<PrivateFile, { status: "notFound" }>;
  range: string | null;
}): Promise<Response> | Response {
  if (file.status === "notModified") {
    return new Response(null, {
      headers: { "Cache-Control": PRIVATE_CACHE_CONTROL, ETag: file.etag },
      status: 304,
    });
  }

  return mediaResponse({
    contentType: file.contentType,
    headers: {
      "Cache-Control": PRIVATE_CACHE_CONTROL,
      ETag: file.etag,
      "X-Content-Type-Options": "nosniff",
    },
    range,
    stream: file.stream,
  });
}
