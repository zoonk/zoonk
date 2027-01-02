import "server-only";
import { readSiteToken } from "@zoonk/auth/site-login";
import { db, matching, tables } from "@zoonk/db";
import { findTeamSite } from "./get-site";
import { isPrivateSite } from "./private-site";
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

type SiteRequest = { host: string; request: Headers };

/**
 * Who is logged in at a company's address, on its team or not. Only the claim asks this, since it's
 * how whoever runs the website takes a page that isn't live from someone else.
 */
export async function siteAccount({ host, request }: SiteRequest) {
  const resolved = await findTeamSite(host, request);

  if (!resolved) {
    return null;
  }

  const { client, custom, hostname, organizationId } = resolved;
  const site = { custom, hostname, organizationId };
  const about = { isPrivate: isPrivateSite(resolved), site, subscribed: resolved.subscribed };

  if (client) {
    const token = siteToken(request);
    const access = token ? await readSiteToken({ site: client, token }) : null;
    return access ? { ...access, ...about } : null;
  }

  const { sessionReader } = await import("@zoonk/auth/session-reader");

  const account = await sessionReader.api.getSession({
    headers: request,
    // The browser's own read of the session renews it, with its cookie (`KeepSignedIn`).
    query: { disableCookieCache: true, disableRefresh: true },
  });

  return account && !account.user.banned ? { ...account, ...about } : null;
}

type SiteAccount = NonNullable<Awaited<ReturnType<typeof siteAccount>>>;

/** The same for everything else: before a company goes live, its address is nobody's but its team's. */
export async function siteIdentity(request: SiteRequest) {
  const account = await siteAccount(request);

  if (!account?.isPrivate) {
    return account;
  }

  const { organizationId } = account.site;
  return (await isMember({ organizationId, userId: account.user.id })) ? account : null;
}

export async function isMember(organizationUser: { organizationId: string; userId: string }) {
  return (await db.$count(tables.members, matching.members(organizationUser))) > 0;
}

export async function hasSiteConsent({
  site,
  user,
  subscribed,
}: Pick<SiteAccount, "site" | "subscribed" | "user">) {
  if (!subscribed || user.isAnonymous) {
    return true;
  }

  const person = await db.query.brandPeople.findFirst({
    columns: { consentedAt: true },
    where: { organizationId: site.organizationId, userId: user.id },
  });

  return Boolean(person?.consentedAt);
}
