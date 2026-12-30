import "server-only";
import { cacheTag } from "next/cache";
import { headers } from "next/headers";
import { requestSiteHost } from "../brands/sites/request";
import { hasSiteConsent, siteIdentity } from "../brands/sites/site-auth";
import { getUserSessionCacheTag } from "../cache/tags";

/** Resolves cookie or bearer identity; the private cache must never share sessions across requests or browsers. */
export async function getSession() {
  "use cache: private";

  const [requestHeaders, { auth }] = await Promise.all([headers(), import("@zoonk/auth")]);

  if (requestSiteHost(requestHeaders) !== null) {
    return null;
  }

  const session = await auth.api.getSession({
    headers: requestHeaders,
    // A render can't write the cookie. Renewing only the stored session here would leave the browser's
    // own read, which renews both, nothing to do until the cookie ran out. The phone apps have no cookie.
    query: { disableRefresh: !requestHeaders.has("authorization") },
  });

  if (session) {
    cacheTag(getUserSessionCacheTag(session.user.id));
  }

  return session;
}

type AccountSession = NonNullable<Awaited<ReturnType<typeof getSession>>>;

type LearnerSite = { hostname: string; organizationId: string; custom: boolean };

export type LearnerSession = {
  session: Pick<AccountSession["session"], "createdAt" | "expiresAt" | "id">;
  site: LearnerSite | null;
  user: Pick<AccountSession["user"], "email" | "id" | "isAnonymous" | "name">;
};

export type MemberSession = LearnerSession & { role: string; site: LearnerSite };

export async function getLearnerSession(): Promise<LearnerSession | null> {
  "use cache: private";

  const request = await headers();
  const host = requestSiteHost(request);

  if (host !== null) {
    const learner = host ? await siteIdentity({ host, request }) : null;

    if (!learner || !(await hasSiteConsent(learner))) {
      return null;
    }

    cacheTag(getUserSessionCacheTag(learner.user.id));
    return { session: learner.session, site: learner.site, user: learner.user };
  }

  const account = await getSession();
  return account ? { ...account, site: null } : null;
}

/** Who is logged in at the company's address this request is for, whatever they agreed to. */
async function getSiteAccount() {
  const request = await headers();
  const host = requestSiteHost(request);
  return host ? siteIdentity({ host, request }) : null;
}

export async function getSiteUserId(): Promise<string | null> {
  const account = await getSiteAccount();
  return account && !account.user.isAnonymous ? account.user.id : null;
}

/**
 * Whether they're logged in at a company's address and only their yes to what it sees is missing, as
 * for someone on its team who has only opened its dashboard.
 */
export async function needsSiteConsent(): Promise<boolean> {
  const learner = await getSiteAccount();
  return learner !== null && !(await hasSiteConsent(learner));
}

export async function getMemberSession(): Promise<MemberSession | null> {
  const learner = await getSiteAccount();

  if (!learner?.site || learner.site.custom || learner.user.isAnonymous) {
    return null;
  }

  const { db } = await import("@zoonk/db");

  const member = await db.query.members.findFirst({
    where: { organizationId: learner.site.organizationId, userId: learner.user.id },
  });

  return member ? { ...learner, role: member.role, site: learner.site } : null;
}
