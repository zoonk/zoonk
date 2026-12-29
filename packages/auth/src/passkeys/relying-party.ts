import { getBaseUrl } from "@zoonk/utils/origin";
import { ADMIN_URL, API_URL } from "@zoonk/utils/url";
import { getAndroidAppOrigins } from "../android-app-origins";

const LOCAL_DOMAIN = /[^.]+\.localhost$/u;

function getRelyingPartyId(): string {
  const { hostname } = new URL(API_URL);

  // Our other pages use passkeys of this address through its `/.well-known/webauthn`, which
  // browsers read only over HTTPS. Local servers have none, so there the apps share a domain.
  return process.env.PASSKEY_RP_ID || (LOCAL_DOMAIN.exec(hostname)?.[0] ?? hostname);
}

/**
 * A passkey belongs to one address for good, so changing this strands every passkey people have.
 * It's the address they log in at. `zoonk.com` can't be it: it redirects to `www`, and Google
 * refuses a redirect when it checks which Android apps may use an address's passkeys
 * (https://developer.android.com/identity/credential-manager/prerequisites).
 */
export const PASSKEY_RP_ID = getRelyingPartyId();

/** Each app registers passkeys, and approves with them, only from its own pages. */
export const PASSKEY_REGISTRATION_ORIGIN = new URL(getBaseUrl()).origin;

/** Our iPhone app signs as the passkey's own address, and our Android app as its certificate. */
export const PASSKEY_LOGIN_ORIGINS = [
  ...new Set([PASSKEY_REGISTRATION_ORIGIN, `https://${PASSKEY_RP_ID}`, ...getAndroidAppOrigins()]),
];

/** Content fixes are approved only from Admin's pages. */
export const PASSKEY_APPROVAL_ORIGIN = new URL(ADMIN_URL).origin;
