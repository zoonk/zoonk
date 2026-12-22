import "server-only";
import { cacheTag } from "next/cache";
import { headers } from "next/headers";
import { requestSiteHost } from "../brands/sites/request";
import { getUserSessionCacheTag } from "../cache/tags";

/** Resolves cookie or bearer identity; the private cache must never share sessions across requests or browsers. */
export async function getSession() {
  "use cache: private";

  const [requestHeaders, { auth }] = await Promise.all([headers(), import("@zoonk/auth")]);

  if (requestSiteHost(requestHeaders) !== null) {
    return null;
  }

  const session = await auth.api.getSession({ headers: requestHeaders });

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
  const account = await getSession();
  return account ? { ...account, site: null } : null;
}

export async function getMemberSession(): Promise<MemberSession | null> {
  const learner = await getLearnerSession();

  if (!learner?.site || learner.site.custom || learner.user.isAnonymous) {
    return null;
  }

  const { prisma } = await import("@zoonk/db");

  const member = await prisma.member.findFirst({
    where: { organizationId: learner.site.organizationId, userId: learner.user.id },
  });

  return member ? { ...learner, role: member.role, site: learner.site } : null;
}
