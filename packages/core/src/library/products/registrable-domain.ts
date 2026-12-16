import { getDomain } from "tldts";

/**
 * Private suffixes count (github.io, vercel.app), so two sites hosted on one platform are two
 * brands. Null for an IP address, a bare suffix or anything that isn't a host.
 */
export function toRegistrableDomain(hostOrUrl: string): string | null {
  return getDomain(hostOrUrl.trim(), { allowPrivateDomains: true });
}
