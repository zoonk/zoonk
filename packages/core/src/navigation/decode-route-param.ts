/**
 * Malformed percent sequences, as in an address encoded the old way, remain unchanged instead of
 * throwing, and so does a null character, which PostgreSQL refuses in any text.
 */
export function decodeRouteParam(param: string) {
  try {
    const decoded = decodeURIComponent(param);
    return decoded.includes("\0") ? param : decoded;
    // oxlint-disable-next-line zoonk/no-silent-catch -- The text as it is still reads, and a malformed route is answered notFound by its page.
  } catch {
    return param;
  }
}
