import { MAIN_URL, SITE_URL } from "@zoonk/utils/url";
import { type PageAddress } from "../public/contract";

const PEOPLE_DOMAIN = "zoonk.me";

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

/**
 * The name of someone's own address, or null for a username that can't have one.
 *
 * @internal
 */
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

/** The address on `zoonk.me` a username gives, whether or not it opens yet. */
export function getPersonSiteAddress(username: string): PageAddress | null {
  const host = toPersonHost(username);
  return host ? { label: host, url: `https://${host}` } : null;
}

export type PersonAddresses = {
  /** The one their page opens at, and which everything that names or lists it gives. */
  open: PageAddress;
  /** Their page on Zoonk, which always answers. */
  page: PageAddress;
  /** An address of their own, open or not. Null when their username can't be one. */
  site: PageAddress | null;
  siteState: "needsAnotherUsername" | "needsPlus" | "ready";
};

/**
 * The one rule for where someone's page opens: their own domain, then `name.zoonk.me`, both part of a
 * subscription, and else their page on Zoonk. `domain` is one that's verified.
 */
export function toPersonAddresses({
  domain,
  isSubscriber,
  username,
}: {
  domain: string | null;
  isSubscriber: boolean;
  username: string;
}): PersonAddresses {
  const page = getPersonAddress(username);

  const site =
    isSubscriber && domain
      ? { label: domain, url: `https://${domain}` }
      : getPersonSiteAddress(username);

  if (!site) {
    return { open: page, page, site, siteState: "needsAnotherUsername" };
  }

  return isSubscriber
    ? { open: site, page, site, siteState: "ready" }
    : { open: page, page, site, siteState: "needsPlus" };
}

/** Where a public page opens: `site` is there only while it does. */
export function getOpenAddress({
  page,
  site,
}: {
  page: PageAddress;
  site: PageAddress | null;
}): PageAddress {
  return site ?? page;
}

/** Both addresses of a username as someone types it, cut around the name. */
export function splitPersonAddresses(username: string) {
  const { label } = getPersonAddress(username);
  const host = toPersonHost(username);
  const nameEnd = host?.indexOf(".") ?? 0;

  return {
    page: { before: label.slice(0, label.length - username.length), name: username },
    site: host ? { after: host.slice(nameEnd), name: host.slice(0, nameEnd) } : null,
  };
}
