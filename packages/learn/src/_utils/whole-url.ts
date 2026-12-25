/** A page's address with its site, to copy or share. Only the browser knows the site it's on. */
export function toWholeUrl(page: string): string {
  return new URL(page, globalThis.location.origin).toString();
}
