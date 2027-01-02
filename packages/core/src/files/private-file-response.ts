import "server-only";
import { mediaResponse } from "@zoonk/utils/media-response";
import { type PrivateFile } from "./read-private-file";

/** Private files may be cached only by the browser, which must revalidate with the reader's session. */
const PRIVATE_CACHE_CONTROL = "private, no-cache";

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
