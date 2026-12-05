import { API_URL, MAIN_URL } from "@zoonk/utils/url";
import { toOwnFileUrl, withFileUrls } from "@zoonk/utils/user-blobs";

const OWN_FILES_URL = `${API_URL}/v1/files`;

function isRootRelative(url: string): boolean {
  return url.startsWith("/") && !url.startsWith("//");
}

export function toApiImageUrl(url: string): string {
  const fileUrl = toOwnFileUrl({ baseUrl: OWN_FILES_URL, url });
  return isRootRelative(fileUrl) ? new URL(fileUrl, MAIN_URL).toString() : fileUrl;
}

/** Every route that returns stored files sends its body through this, so clients can load them. */
export function withApiImageUrls(body: unknown): unknown {
  return withFileUrls(body, toApiImageUrl);
}
