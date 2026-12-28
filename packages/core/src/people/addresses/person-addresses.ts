import { MAIN_URL, SITE_URL } from "@zoonk/utils/url";
import { type PageAddress } from "../public/contract";

export const PEOPLE_DOMAIN = "zoonk.me";

const PAGES_DOMAIN = "zoonk.com";

/** Someone's page on Zoonk, without "www" so a code of it has fewer squares. */
export function getPersonAddress(username: string): PageAddress {
  const label = `${PAGES_DOMAIN}/@${username}`;
  const isLive = MAIN_URL === SITE_URL;

  return {
    label,
    url: isLive ? `https://${label}` : new URL(`/@${username}`, MAIN_URL).toString(),
  };
}

/**
 * A host can't start or end with a hyphen, and a browser shows one that starts with `xn--` in other
 * letters.
 */
function canBeHost(username: string): boolean {
  return !username.startsWith("_") && !username.endsWith("_") && !username.startsWith("xn__");
}

/** The name of someone's own address, or null for a username that can't have one. */
export function toPersonHost(username: string): string | null {
  return canBeHost(username) ? `${username.replaceAll("_", "-")}.${PEOPLE_DOMAIN}` : null;
}

/** The username an address on `zoonk.me` belongs to. Null for any other host. */
export function readPersonHost(host: string): string | null {
  const name = host.toLowerCase().split(":")[0] ?? "";
  const label = name.endsWith(`.${PEOPLE_DOMAIN}`) ? name.slice(0, -PEOPLE_DOMAIN.length - 1) : "";
  const username = label.replaceAll("-", "_");
  return /^[a-z0-9-]+$/u.test(label) && toPersonHost(username) === name ? username : null;
}

/** Someone's own address, which opens while they subscribe and their page is public. */
export function getPersonSiteAddress(username: string): PageAddress | null {
  const host = toPersonHost(username);
  return host ? { label: host, url: `https://${host}` } : null;
}
