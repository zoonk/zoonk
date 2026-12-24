import "server-only";
import { linkGuestAccount } from "@zoonk/auth/guests/link-guest-account";
import {
  readSiteToken,
  redeemSiteCode,
  revokeSiteToken,
  startSiteGuest,
} from "@zoonk/auth/site-login";
import { headers } from "next/headers";
import { findTeamSite } from "./get-site";
import { requestSiteHost } from "./request";
import { hasSiteConsent, siteToken } from "./site-auth";

/** A team signs in before its company goes live too. What they see after it checks who they are. */
export async function getSignInSite() {
  const request = await headers();
  const host = requestSiteHost(request);
  return host ? findTeamSite(host, request) : null;
}

export async function completeSiteSignIn({ code, verifier }: { code: string; verifier: string }) {
  const site = await getSignInSite();

  if (!site?.client) {
    return null;
  }

  const client = site.client;
  const existing = siteToken(await headers());
  const token = await redeemSiteCode({ code, site: client, verifier });

  if (!token) {
    return null;
  }

  const [account, guest] = await Promise.all([
    readSiteToken({ site: client, token }),
    existing ? readSiteToken({ site: client, token: existing }) : null,
  ]);

  if (!account || account.user.isAnonymous) {
    return null;
  }

  // The sign-in provider would hand out a code to anyone who knows the site's client: only a yes on
  // our own page makes it a login.
  if (!(await hasSiteConsent({ ...account, site, subscribed: site.subscribed }))) {
    await revokeSiteToken({ site: client, token });
    return null;
  }

  if (guest?.user.isAnonymous) {
    await linkGuestAccount({
      account: account.user,
      guestSessionId: guest.session.id,
      guestUserId: guest.user.id,
      sessionId: account.session.id,
    });
  }

  return token;
}

export async function siteGuest() {
  const [site, request] = await Promise.all([getSignInSite(), headers()]);

  if (!site?.client) {
    return null;
  }

  const current = siteToken(request);

  if (current && (await readSiteToken({ site: site.client, token: current }))) {
    return null;
  }

  const token = await startSiteGuest({ headers: request, site: site.client });

  if (!token) {
    return null;
  }

  const guest = await readSiteToken({ site: site.client, token });
  return guest?.user.isAnonymous ? { token, user: guest.user } : null;
}

export async function siteSignOut() {
  const [site, request] = await Promise.all([getSignInSite(), headers()]);
  const token = siteToken(request);

  if (site?.client && token) {
    await revokeSiteToken({ site: site.client, token });
  }
}
