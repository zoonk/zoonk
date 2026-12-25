/** The site a link is on, without "www."; null for one that can't be read. */
export function getSiteHost(url: string | null): string | null {
  return url && URL.canParse(url) ? new URL(url).hostname.replace(/^www\./u, "") : null;
}
