const SCHEME = /^[a-z][a-z\d+.-]*:\/\//iu;
const NAMED_HOST = /^(?:[a-z\d](?:[a-z\d-]*[a-z\d])?\.)+(?:[a-z]{2,}|xn--[a-z\d-]+)$/u;

/** The address of a website typed any usual way (`acme.com`, `https://www.acme.com/x`), or null. */
export function parseWebsiteAddress(typed: string): string | null {
  const text = typed.trim();
  const url = URL.parse(SCHEME.test(text) ? text : `https://${text}`);

  if (!url || !/^https?:$/u.test(url.protocol) || url.username || url.password) {
    return null;
  }

  return NAMED_HOST.test(url.hostname.replace(/\.$/u, "")) ? url.href : null;
}
