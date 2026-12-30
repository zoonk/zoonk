import { isLocalhostSupported } from "@zoonk/utils/environment";
import { ZOONK_HOSTS } from "@zoonk/utils/zoonk-hosts";

const MAX_HOST_LENGTH = 253;
const MAX_PORT = 65_535;
const LABEL = /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/u;

function isSiteSlug(value: string) {
  return LABEL.test(value) && !ZOONK_HOSTS.has(value);
}

export function hostnameOf(authority: string) {
  const match = /^(?<host>[a-z0-9.-]+?)(?:\.)?(?::(?<port>[0-9]{1,5}))?$/iu.exec(authority);
  const host = match?.groups?.host?.toLowerCase();

  if (
    !host ||
    host.length > MAX_HOST_LENGTH ||
    Number(match?.groups?.port) > MAX_PORT ||
    !host.split(".").every((label) => LABEL.test(label))
  ) {
    return null;
  }

  return URL.canParse(`https://${host}`) && new URL(`https://${host}`).hostname === host
    ? host
    : null;
}

/** Zoonk's own company has a page like any other, which may open at `learn.zoonk.com`. */
function isZoonkSite(host: string) {
  const [name = "", ...rest] = host.split(".");
  return rest.join(".") === "zoonk.com" && isSiteSlug(name);
}

/** Locally our apps are `main.<checkout folder>.localhost`; a company is one name, `acme.localhost`. */
export function isPlatformHost(host: string) {
  return (
    (/(?:^|\.)zoonk\.(?:com|dev)$/u.test(host) && !isZoonkSite(host)) ||
    (isLocalhostSupported() &&
      (host === "localhost" || host === "127.0.0.1" || /\..+\.localhost$/u.test(host))) ||
    (process.env.VERCEL_ENV !== "production" && host.endsWith("-zoonk.vercel.app"))
  );
}

export function siteAddress(authority: string) {
  const hostname = hostnameOf(authority);

  if (
    !hostname ||
    !hostname.includes(".") ||
    /\.\d+$/u.test(hostname) ||
    isPlatformHost(hostname) ||
    hostname === "zoonk.app"
  ) {
    return null;
  }

  const [slug, ...rest] = hostname.split(".");
  const domain = rest.join(".");

  if (domain === "zoonk.app" || (domain === "localhost" && isLocalhostSupported())) {
    return slug && isSiteSlug(slug) ? { hostname, slug } : null;
  }

  if (
    hostname.endsWith(".zoonk.app") ||
    hostname.endsWith(".localhost") ||
    hostname.endsWith(".vercel.app")
  ) {
    return null;
  }

  return { hostname, slug: null };
}
