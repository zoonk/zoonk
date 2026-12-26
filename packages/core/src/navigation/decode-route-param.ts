/** Malformed percent sequences, as in an address encoded the old way, remain unchanged instead of throwing. */
function decode(param: string) {
  try {
    return decodeURIComponent(param);
    // oxlint-disable-next-line zoonk/no-silent-catch -- The text as it is still reads, and a malformed route is answered notFound by its page.
  } catch {
    return param;
  }
}

/** A null character stays encoded, since PostgreSQL refuses it in any text. */
export function decodeRouteParam(param: string) {
  return decode(param).replaceAll("\0", "%00");
}
