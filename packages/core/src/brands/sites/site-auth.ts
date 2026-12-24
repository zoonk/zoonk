import "server-only";
import { readSiteToken } from "@zoonk/auth/site-login";
import { prisma } from "@zoonk/db";
import { findLiveSite } from "./get-site";
import { SITE_COOKIE } from "./request";

export function siteToken(request: Headers) {
  const bearer = request.get("authorization");

  if (bearer) {
    return /^Bearer (?<token>\S+)$/iu.exec(bearer)?.groups?.token;
  }

  return request
    .get("cookie")
    ?.split(";")
    .map((part) => part.trim())
    .find((part) => part.startsWith(`${SITE_COOKIE}=`))
    ?.slice(SITE_COOKIE.length + 1);
}

export async function siteIdentity({ host, request }: { host: string; request: Headers }) {
  const resolved = await findLiveSite(host, request);

  if (!resolved) {
    return null;
  }

  const { client, custom, hostname, organizationId } = resolved;
  const site = { custom, hostname, organizationId };

  if (client) {
    const token = siteToken(request);
    const access = token ? await readSiteToken({ site: client, token }) : null;
    return access ? { ...access, site, subscribed: resolved.subscribed } : null;
  }

  const { auth } = await import("@zoonk/auth");

  const account = await auth.api.getSession({
    headers: request,
    // The browser's own read of the session renews it, with its cookie (`KeepSignedIn`).
    query: { disableCookieCache: true, disableRefresh: true },
  });

  if (!account || account.user.banned) {
    return null;
  }

  return { ...account, site, subscribed: resolved.subscribed };
}

export async function hasSiteConsent({
  site,
  user,
  subscribed,
}: NonNullable<Awaited<ReturnType<typeof siteIdentity>>>) {
  if (!subscribed || user.isAnonymous) {
    return true;
  }

  const person = await prisma.brandPerson.findUnique({
    select: { consentedAt: true },
    where: { organizationUser: { organizationId: site.organizationId, userId: user.id } },
  });

  return Boolean(person?.consentedAt);
}
