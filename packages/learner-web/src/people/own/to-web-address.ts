/** "example.com" is what people type, so it becomes a whole address. Null when it can't be one. */
export function toWebAddress(typed: string): string | null {
  const text = typed.trim().replace(/^http:\/\//iu, "https://");
  const address = /^https:\/\//iu.test(text) ? text : `https://${text}`;

  if (!text || !URL.canParse(address)) {
    return null;
  }

  const { hostname, href } = new URL(address);
  return hostname.includes(".") && !/\s/u.test(text) ? href : null;
}

/** A saved web address as people read it. */
export function toAddressLabel(url: string): string {
  return url.replace(/^https:\/\/(?:www\.)?/u, "").replace(/\/$/u, "");
}
