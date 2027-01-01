import "server-only";
import { type BrandScope } from "@zoonk/auth/brand-access-contract";
import { asc, db } from "@zoonk/db";
import { AI_ORG_SLUG } from "@zoonk/utils/org";
import { headers } from "next/headers";
import { readBearerToken } from "../../auth/bearer-token";
import { getMemberSession, getSession } from "../../users/get-session";
import { findBrandSubscription } from "../sites/subscription";
import { type BrandRole, holdsRole, readBrandRole } from "../team/roles";
import { isDemoCompany } from "./demo-company";

/** A person working in the dashboard themselves, not an AI acting for them. */
export const DASHBOARD_CLIENT = "dashboard";

export type BrandActor = {
  clientId: string;
  organizationId: string;
  role: BrandRole;
  /**
   * They may see what only the company's team does. A person always does; their AI tools only once an
   * owner allows it. Anything a tool can reach leaves the rest out, as if it didn't exist.
   */
  seesTeam: boolean;
  slug: string;
  userId: string;
};

/**
 * `notFound` is the same answer for a company that doesn't exist and one this person isn't in.
 * `needs` is what an AI tool's connection lacks, rather than its person's role.
 */
export type BrandRefusal = {
  needs?: BrandScope;
  status: "forbidden" | "notFound" | "unauthorized";
};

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

/** Null unless the request carries the token of an AI tool, whatever it may do. */
export async function readTool() {
  const token = readBearerToken(await headers());

  if (!token) {
    return null;
  }

  const { auth } = await import("@zoonk/auth");
  return auth.api.verifyBrandAccessToken({ body: { token } });
}

type Caller = { clientId: string; organizationId: string; userId: string };

/** A tool acts for its person in the one company they picked; only our CLI names it each time. */
async function getToolCaller(
  scope: BrandScope,
  organizationId?: string,
): Promise<BrandRefusal | Caller | null> {
  const tool = await readTool();

  if (!tool) {
    return null;
  }

  const company = tool.organizationId ?? organizationId;

  if (!company || (organizationId !== undefined && organizationId !== company)) {
    return { status: "notFound" };
  }

  if (!tool.scopes.includes(scope)) {
    return { needs: scope, status: "forbidden" };
  }

  const user = await db.query.users.findFirst({ where: { id: tool.userId } });

  return isActive(user)
    ? { clientId: tool.clientId, organizationId: company, userId: tool.userId }
    : { status: "unauthorized" };
}

export function isActive(
  user: { banned: boolean | null; isAnonymous: boolean | null } | null | undefined,
): boolean {
  return Boolean(user && !user.banned && !user.isAnonymous);
}

async function getPersonCaller(organizationId?: string): Promise<BrandRefusal | Caller> {
  const request = await getRequestMember(organizationId);

  const session =
    request &&
    (await db.query.sessions.findFirst({
      columns: { expiresAt: true, impersonatedBy: true, userId: true },
      where: { id: request.sessionId },
      with: { user: true },
    }));

  return session &&
    session.userId === request.userId &&
    session.expiresAt > new Date() &&
    !session.impersonatedBy &&
    isActive(session.user)
    ? { clientId: DASHBOARD_CLIENT, organizationId: request.organizationId, userId: request.userId }
    : { status: "unauthorized" };
}

type ActorResult = BrandRefusal | (BrandActor & { status: "ready" });

async function toActor(caller: BrandRefusal | Caller, role: BrandRole): Promise<ActorResult> {
  if ("status" in caller) {
    return caller;
  }

  const member = await db.query.members.findFirst({
    columns: { organizationId: true, role: true },
    where: {
      organization: {
        brandSite: { claimedAt: { isNotNull: true }, removedAt: { isNull: true } },
        slug: { ne: AI_ORG_SLUG },
      },
      organizationId: caller.organizationId,
      userId: caller.userId,
    },
    with: {
      organization: {
        columns: { slug: true },
        with: { brandSite: { columns: { toolsSeeTeam: true } } },
      },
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
 * The person acting for a company in this request, with at least `role`. Their session, account,
 * membership and the company's page are read fresh, so losing any of them applies at once.
 *
 * An AI tool's token counts only where `toolScope` names what it needs. Without it, such as where
 * something is approved or published, only a signed-in person passes.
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
  const tool = toolScope ? await getToolCaller(toolScope, organizationId) : null;
  return toActor(tool ?? (await getPersonCaller(organizationId)), role);
}

/**
 * Internal workflow bridge. The company's first owner, for what the team asked for and a run finishes
 * without them.
 */
export async function getOwnerActor(organizationId: string): Promise<ActorResult> {
  const owner = await db.query.members.findFirst({
    orderBy: (row) => [asc(row.createdAt), asc(row.id)],
    where: { organizationId, role: "owner" },
  });

  return owner
    ? toActor({ clientId: DASHBOARD_CLIENT, organizationId, userId: owner.userId }, "owner")
    : { status: "notFound" };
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

  const isTried = request.toolScope !== undefined && isDemoCompany(actor.organizationId);

  const isCovered =
    isTried || (await findBrandSubscription({ organizationId: actor.organizationId }));

  return isCovered ? actor : { status: "subscriptionNeeded" };
}
