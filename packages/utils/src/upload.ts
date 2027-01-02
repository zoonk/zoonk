export const DEFAULT_IMAGE_QUALITY = 80;

/** What one request to our servers can carry. */
export const MAX_REQUEST_FILE_BYTES = 4_000_000;

export function normalizeContentType(contentType: string): string {
  return contentType.split(";")[0]?.trim().toLowerCase() ?? "";
}
