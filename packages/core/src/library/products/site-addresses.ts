import { toRegistrableDomain } from "./registrable-domain";

const TRAILING_SLASHES = /\/+$/u;
const WWW = /^www\./u;

export function toPath(url: string): string {
  return new URL(url).pathname.replace(TRAILING_SLASHES, "");
}

export function toHost(url: string): string {
  return new URL(url).hostname.replace(WWW, "");
}

export function isSamePage(a: string, b: string): boolean {
  return toHost(a) === toHost(b) && toPath(a) === toPath(b);
}

/** The path after `base`'s on the same host ("" for `base` itself); null when `url` isn't under it. */
export function readPathUnder({ base, url }: { base: string; url: string }): string | null {
  const [basePath, path] = [toPath(base), toPath(url)];

  if (toHost(base) !== toHost(url)) {
    return null;
  }

  return path === basePath || path.startsWith(`${basePath}/`) ? path.slice(basePath.length) : null;
}

/**
 * A homepage's site is its whole registrable domain. A page with a path, such as a repository on a
 * code host, speaks only for itself and the pages under it: the rest of that host is other people's.
 */
export function isOnProductSite({ productUrl, url }: { productUrl: string; url: string }): boolean {
  return toPath(productUrl) === ""
    ? toRegistrableDomain(url) === toRegistrableDomain(productUrl)
    : readPathUnder({ base: productUrl, url }) !== null;
}

export function isDomainHome(url: string): boolean {
  const domain = toRegistrableDomain(url);
  return toPath(url) === "" && (toHost(url) === domain || toHost(url) === `www.${domain}`);
}
