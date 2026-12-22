import "server-only";
import { prisma } from "@zoonk/db";
import { AI_ORG_SLUG } from "@zoonk/utils/org";
import { getMemberSession, getSession } from "../../users/get-session";
import { findBrandSubscription } from "../sites/subscription";
import { type BrandRole, holdsRole, readBrandRole } from "../team/roles";

/** A person working in the dashboard themselves, not an AI acting for them. */
export const DASHBOARD_CLIENT = "dashboard";

export type BrandActor = {
  clientId: string;
  organizationId: string;
  role: BrandRole;
  slug: string;
  userId: string;
};

/** `notFound` is the same answer for a company that doesn't exist and one this person isn't in. */
export type BrandRefusal = { status: "forbidden" | "notFound" | "unauthorized" };

/** On a company's site the address names the company, so another one asked for there isn't found. */
async function getRequestMember(organizationId?: string) {
  const member = await getMemberSession();

  if (member) {
    const asked = organizationId ?? member.site.organizationId;

    return asked === member.site.organizationId
      ? { organizationId: asked, sessionId: member.session.id, userId: member.user.id }
      : null;
  }

  const account = organizationId ? await getSession() : null;

  return account && organizationId
    ? { organizationId, sessionId: account.session.id, userId: account.user.id }
    : null;
}

/**
 * The person acting for a company in this request, with at least `role`. Their session, account,
 * membership and the company's page are read fresh, so losing any of them applies at once.
 */
export async function getBrandActor({
  organizationId,
  role,
}: {
  organizationId?: string;
  role: BrandRole;
}): Promise<BrandRefusal | (BrandActor & { status: "ready" })> {
  const request = await getRequestMember(organizationId);

  if (!request) {
    return { status: "unauthorized" };
  }

  const { userId } = request;

  const [session, member] = await Promise.all([
    prisma.session.findUnique({
      select: { expiresAt: true, impersonatedBy: true, user: true, userId: true },
      where: { id: request.sessionId },
    }),
    prisma.member.findFirst({
      select: { organization: { select: { slug: true } }, role: true },
      where: {
        organization: {
          brandSite: { claimedAt: { not: null }, removedAt: null },
          slug: { not: AI_ORG_SLUG },
        },
        organizationId: request.organizationId,
        userId,
      },
    }),
  ]);

  if (
    !session ||
    session.userId !== userId ||
    session.expiresAt <= new Date() ||
    session.impersonatedBy ||
    session.user.banned ||
    session.user.isAnonymous
  ) {
    return { status: "unauthorized" };
  }

  const held = member && readBrandRole(member.role);

  if (!held) {
    return { status: "notFound" };
  }

  return holdsRole(held, role)
    ? {
        clientId: DASHBOARD_CLIENT,
        organizationId: request.organizationId,
        role: held,
        slug: member.organization.slug,
        status: "ready",
        userId,
      }
    : { status: "forbidden" };
}

/**
 * The same, for changing the company's content, which only a subscribed company does. A company
 * that stopped paying still reads its history.
 */
export async function getBrandEditor(request: {
  organizationId?: string;
  role: BrandRole;
}): Promise<BrandRefusal | { status: "subscriptionNeeded" } | (BrandActor & { status: "ready" })> {
  const actor = await getBrandActor(request);

  if (actor.status !== "ready") {
    return actor;
  }

  const subscription = await findBrandSubscription({ organizationId: actor.organizationId });
  return subscription ? actor : { status: "subscriptionNeeded" };
}
