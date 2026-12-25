import "server-only";
import { cacheTag } from "next/cache";
import { headers } from "next/headers";
import { requestSiteHost } from "../brands/sites/request";
import { hasSiteConsent, siteIdentity } from "../brands/sites/site-auth";
import { getUserSessionCacheTag } from "../cache/tags";

/** Resolves cookie or bearer identity; the private cache must never share sessions across requests or browsers. */
export async function getSession() {
  "use cache: private";

  const [requestHeaders, { sessionReader }] = await Promise.all([
    headers(),
    import("@zoonk/auth/session-reader"),
  ]);

  if (requestSiteHost(requestHeaders) !== null) {
    return null;
  }

  const session = await sessionReader.api.getSession({ headers: requestHeaders });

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

export async function getMemberSession(): Promise<MemberSession | null> {
  const request = await headers();
  const host = requestSiteHost(request);
  const learner = host ? await siteIdentity({ host, request }) : null;

  if (!learner?.site || learner.site.custom || learner.user.isAnonymous) {
    return null;
  }

  const { db } = await import("@zoonk/db");

  const member = await db.query.members.findFirst({
    where: { organizationId: learner.site.organizationId, userId: learner.user.id },
  });

  return member ? { ...learner, role: member.role, site: learner.site } : null;
}
