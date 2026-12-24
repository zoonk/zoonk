import { getDomain, parse } from "tldts";

/** Where companies keep a help center under a name of their own, which the public list leaves out. */
const HELP_HOSTS = new Set([
  "crisp.help",
  "document360.io",
  "freshdesk.com",
  "gorgias.help",
  "helpjuice.com",
  "helpscoutdocs.com",
  "readme.io",
  "tawk.help",
  "zendesk.com",
  "zohodesk.com",
]);

/** The ones it does list. */
const LISTED_HELP_HOSTS = new Set(["gitbook.io"]);
/** The platform's own names, which no company there has. */
const PLATFORM_NAMES = new Set(["developer", "help", "support", "www"]);

/**
 * Private suffixes count (github.io, vercel.app), and so do help center hosts, so two sites hosted on
 * one platform are two brands. Null for an IP address, a bare suffix or anything that isn't a host.
 */
export function toRegistrableDomain(hostOrUrl: string): string | null {
  const { domain, subdomain } = parse(hostOrUrl.trim(), { allowPrivateDomains: true });
  const name = subdomain?.split(".").at(-1);

  return domain && name && HELP_HOSTS.has(domain) && !PLATFORM_NAMES.has(name)
    ? `${name}.${domain}`
    : domain;
}

/** Whether a site is on someone else's domain, where its company has no mailbox and no DNS. */
export function isHosted(hostOrUrl: string): boolean {
  return toRegistrableDomain(hostOrUrl) !== getDomain(hostOrUrl.trim());
}

/** Whether it's a company's help center at one of the hosts that only keep those. */
export function isHostedHelp(hostOrUrl: string): boolean {
  const [, ...host] = toRegistrableDomain(hostOrUrl)?.split(".") ?? [];
  const platform = host.join(".");
  return HELP_HOSTS.has(platform) || LISTED_HELP_HOSTS.has(platform);
}
