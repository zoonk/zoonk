import "server-only";
import { authorizeSite } from "@zoonk/auth/site-login";
import { prisma } from "@zoonk/db";
import { headers } from "next/headers";
import { getSession } from "../../users/get-session";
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
    prisma.user.findFirst({
      select: { email: true, id: true, name: true, username: true },
      where: { OR: [{ banned: false }, { banned: null }], id: userId },
    }),
    prisma.brandPerson.findUnique({ where: { organizationUser: { organizationId, userId } } }),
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
  const organizationUser = { organizationId: site.organizationId, userId: user.id };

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

    const consentedAt = new Date();

    await prisma.brandPerson.upsert({
      create: { ...organizationUser, consentedAt },
      update: { consentedAt },
      where: { organizationUser },
    });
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
