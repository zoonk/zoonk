import "server-only";
import { authorizeSite } from "@zoonk/auth/site-login";
import { db } from "@zoonk/db";
import { headers } from "next/headers";
import { getSession } from "../../users/get-session";
import { saveConsent } from "./_utils/save-consent";
import { findTeamSite } from "./get-site";
import { isPrivateSite } from "./private-site";
import { isMember } from "./site-auth";

/**
 * `askedOf` is who the company's site has logged in. Zoonk.com keeps its own login, which can be
 * another account of theirs: a yes from that one would share the wrong person and open nothing.
 */
export async function getSiteConsent(hostname: string, askedOf?: string | null) {
  const [account, site] = await Promise.all([getSession(), findTeamSite(hostname)]);

  if (!site) {
    return null;
  }

  if (!account || account.user.isAnonymous) {
    return { status: "login" as const };
  }

  if (askedOf && account.user.id !== askedOf) {
    return {
      company: isPrivateSite(site)
        ? { color: null, logo: null, name: site.website ?? site.hostname }
        : { color: site.color, logo: site.logo, name: site.name },
      status: "otherAccount" as const,
      user: account.user,
    };
  }

  const userId = account.user.id;
  const { organizationId } = site;

  if (isPrivateSite(site) && !(await isMember({ organizationId, userId }))) {
    return null;
  }

  const [user, person, opening] = await Promise.all([
    db.query.users.findFirst({
      columns: { email: true, id: true, image: true, name: true, username: true },
      where: { OR: [{ banned: false }, { banned: { isNull: true } }], id: userId },
    }),
    db.query.brandPeople.findFirst({ where: { organizationId, userId } }),
    db.query.brandOpenings.findFirst({
      columns: { id: true },
      where: { organizationId, status: "open" },
    }),
  ]);

  if (!user) {
    return null;
  }

  return {
    consented: Boolean(person?.consentedAt),
    /** The company sees who prepares for its jobs too. */
    isHiring: opening !== undefined,
    site,
    status: "ready" as const,
    user,
  };
}

export async function continueToSite({
  hostname,
  confirmation,
  oauth,
}: {
  hostname: string;
  confirmation?: { organizationId: string; userId: string };
  oauth?: { challenge: string; state: string };
}) {
  const consent = await getSiteConsent(hostname);

  if (consent?.status !== "ready") {
    return null;
  }

  const { site, user } = consent;

  if (
    confirmation &&
    (confirmation.organizationId !== site.organizationId || confirmation.userId !== user.id)
  ) {
    return null;
  }

  if (
    oauth &&
    (!site.client || ![oauth.state, oauth.challenge].every((value) => /^[\w-]{43}$/u.test(value)))
  ) {
    return null;
  }

  if (!consent.consented && site.subscribed) {
    if (!confirmation) {
      return null;
    }

    await saveConsent({ organizationId: site.organizationId, userId: user.id });
  }

  if (!oauth) {
    return { code: null };
  }

  if (!site.client) {
    return null;
  }

  const code = await authorizeSite({ ...oauth, headers: await headers(), site: site.client });
  return code ? { code } : null;
}
