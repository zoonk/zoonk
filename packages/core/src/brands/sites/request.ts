import { createHmac } from "node:crypto";
import { getAuthSecret } from "@zoonk/auth/auth-secret";
import { matchesSharedSecret } from "@zoonk/utils/shared-secret";
import { hostnameOf, isPlatformHost, siteAddress } from "./host";

export const PREVIEW_HEADER = "x-zoonk-site-preview";
export const PREVIEW_COOKIE = "zoonk-site-preview";
const SITE_HEADER = "x-zoonk-site";
const PROOF_HEADER = "x-zoonk-site-proof";
/** What a site's server passes on when it asks the API for the person it serves. */
export const SITE_REQUEST_HEADERS = [SITE_HEADER, PROOF_HEADER] as const;
export const SITE_COOKIE = "__Host-zoonk-site";

function proof(host: string) {
  const secret = getAuthSecret();

  if (!secret) {
    throw new Error("Missing auth secret");
  }

  return createHmac("sha256", secret).update(`site-host:${host}`).digest("base64url");
}

export function siteHeaders(host: string) {
  return { [PROOF_HEADER]: proof(host), [SITE_HEADER]: host };
}

/** Only the site's server can put its host on an API request. */
export function requestSiteHost(headers: Headers) {
  const authority = headers.get("host");
  const host = authority && hostnameOf(authority);

  if (authority && (!host || !isPlatformHost(host))) {
    return siteAddress(authority)?.hostname ?? "";
  }

  const forwarded = headers.get(SITE_HEADER);

  if (forwarded === null) {
    return null;
  }

  return matchesSharedSecret(proof(forwarded), headers.get(PROOF_HEADER)) ? forwarded : "";
}
