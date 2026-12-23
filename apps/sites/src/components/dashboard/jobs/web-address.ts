/** People type an address without its `https://`. */
export function toWebAddress(typed: string): string {
  const address = typed.trim();
  return address === "" || /^https?:/iu.test(address) ? address : `https://${address}`;
}

/** An address as people read it. */
export function toShownAddress(url: string): string {
  return url.replace(/^https?:\/\/(?:www\.)?/iu, "").replace(/\/$/u, "");
}
