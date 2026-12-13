/** Malformed percent sequences remain unchanged so invalid routes can return notFound instead of throwing. */
export function decodeRouteParam(param: string) {
  try {
    return decodeURIComponent(param);
    // oxlint-disable-next-line zoonk/no-silent-catch -- A malformed route is answered notFound by its page.
  } catch {
    return param;
  }
}
