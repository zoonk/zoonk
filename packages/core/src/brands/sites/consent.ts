import "server-only";
import { authorizeSite } from "@zoonk/auth/site-login";
import { and, or, prisma } from "@zoonk/db";
import { headers } from "next/headers";
import { getSession } from "../../users/get-session";
import { saveConsent } from "./_utils/save-consent";
import { findLiveSite } from "./get-site";

export async function getSiteConsent(hostname: string) {
  const [account, site] = await Promise.all([getSession(), findLiveSite(hostname)]);

  if (!site) {
    return null;
  }

  if (!account || account.user.isAnonymous) {
    return { status: "login" as const };
  }

  const userId = account.user.id;
  const { organizationId } = site;

  const [user, person] = await Promise.all([
    prisma.orm.public.User.where((row) =>
      and(or(row.banned.eq(false), row.banned.isNull()), row.id.eq(userId)),
    )
      .select("email", "id", "image", "name", "username")
      .first(),
    prisma.orm.public.BrandPerson.where({ organizationId, userId }).first(),
  ]);

  if (!user) {
    return null;
  }

  return { consented: Boolean(person?.consentedAt), site, status: "ready" as const, user };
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
