import "server-only";
import { type BrandScope } from "@zoonk/auth/brand-access-contract";
import { prisma } from "@zoonk/db";
import { AI_ORG_SLUG } from "@zoonk/utils/org";
import {
  type CompanyCaller,
  type CompanyRefusal,
  DASHBOARD_CLIENT,
  getCompanyCaller,
  getToolCaller,
} from "../../companies/company-caller";
import { findBrandSubscription } from "../sites/subscription";
import { type BrandRole, holdsRole, readBrandRole } from "../team/roles";

export type BrandActor = CompanyCaller & {
  role: BrandRole;
  /**
   * They may see what only the company's team does. A person always does; their AI tools only once an
   * owner allows it. Anything a tool can reach leaves the rest out, as if it didn't exist.
   */
  seesTeam: boolean;
  slug: string;
};

export type BrandRefusal = CompanyRefusal;

type ActorResult = BrandRefusal | (BrandActor & { status: "ready" });

async function toActor(
  caller: BrandRefusal | CompanyCaller,
  role: BrandRole,
): Promise<ActorResult> {
  if ("status" in caller) {
    return caller;
  }

  const member = await prisma.member.findFirst({
    select: {
      organization: { select: { brandSite: { select: { toolsSeeTeam: true } }, slug: true } },
      organizationId: true,
      role: true,
    },
    where: {
      organization: {
        brandSite: { claimedAt: { not: null }, removedAt: null },
        slug: { not: AI_ORG_SLUG },
      },
      organizationId: caller.organizationId,
      userId: caller.userId,
    },
  });

  const held = member && readBrandRole(member.role);

  if (!held) {
    return { status: "notFound" };
  }

  if (!holdsRole(held, role)) {
    return { status: "forbidden" };
  }

  const { organization, organizationId } = member;
  const { brandSite, slug } = organization;
  const seesTeam = caller.clientId === DASHBOARD_CLIENT || brandSite?.toolsSeeTeam === true;

  // The company that matched, never what was sent: an untyped caller could send a filter instead of an id.
  return { ...caller, organizationId, role: held, seesTeam, slug, status: "ready" };
}

/**
 * The person acting for a company in this request, with at least `role`. Their membership and the
 * company's page are read fresh, as `getCompanyCaller` reads their session, so losing any of them
 * applies at once.
 */
export async function getBrandActor({
  organizationId,
  role,
  toolScope,
}: {
  organizationId?: string;
  role: BrandRole;
  toolScope?: BrandScope;
}): Promise<ActorResult> {
  return toActor(await getCompanyCaller({ organizationId, toolScope }), role);
}

/** The same, for a request only an AI tool or our command line makes. */
export async function getBrandToolActor({
  organizationId,
  role,
  toolScope,
}: {
  organizationId?: string;
  role: BrandRole;
  toolScope: BrandScope;
}): Promise<ActorResult> {
  const tool = await getToolCaller(toolScope, organizationId);
  return toActor(tool ?? { status: "unauthorized" }, role);
}

/**
 * The same, for changing the company's content, which only a subscribed company does. A company
 * that stopped paying still reads its history.
 */
export async function getBrandEditor(request: {
  organizationId?: string;
  role: BrandRole;
  toolScope?: BrandScope;
}): Promise<BrandRefusal | { status: "subscriptionNeeded" } | (BrandActor & { status: "ready" })> {
  const actor = await getBrandActor(request);

  if (actor.status !== "ready") {
    return actor;
  }

  const subscription = await findBrandSubscription({ organizationId: actor.organizationId });
  return subscription ? actor : { status: "subscriptionNeeded" };
}
