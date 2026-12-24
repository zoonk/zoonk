import "server-only";
import { type BrandScope } from "@zoonk/auth/brand-access-contract";
import { prisma } from "@zoonk/db";
import { isUuid } from "@zoonk/utils/uuid";
import { headers } from "next/headers";
import { readBearerToken } from "../auth/bearer-token";
import { getMemberSession, getSession } from "../users/get-session";

/** A person working in the dashboard themselves, not an AI acting for them. */
export const DASHBOARD_CLIENT = "dashboard";

/**
 * `notFound` is the same answer for a company that doesn't exist and one this person isn't in.
 * `needs` is what an AI tool's connection lacks, rather than its person's role.
 */
export type CompanyRefusal = {
  needs?: BrandScope;
  status: "forbidden" | "notFound" | "unauthorized";
};

/** Someone, or an AI acting for them, asking for a company. Nothing here says they belong to it. */
export type CompanyCaller = { clientId: string; organizationId: string; userId: string };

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

/** A tool acts for its person in the one company they picked; only our CLI names it each time. */
export async function getToolCaller(
  scope: BrandScope,
  organizationId?: string,
): Promise<CompanyRefusal | CompanyCaller | null> {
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

  const user = await prisma.user.findUnique({ where: { id: tool.userId } });

  return isActive(user)
    ? { clientId: tool.clientId, organizationId: company, userId: tool.userId }
    : { status: "unauthorized" };
}

export function isActive(
  user: { banned: boolean | null; isAnonymous: boolean | null } | null,
): boolean {
  return Boolean(user && !user.banned && !user.isAnonymous);
}

async function getPersonCaller(organizationId?: string): Promise<CompanyRefusal | CompanyCaller> {
  const request = await getRequestMember(organizationId);

  const session =
    request &&
    (await prisma.session.findUnique({
      select: { expiresAt: true, impersonatedBy: true, user: true, userId: true },
      where: { id: request.sessionId },
    }));

  return session &&
    session.userId === request.userId &&
    session.expiresAt > new Date() &&
    !session.impersonatedBy &&
    isActive(session.user)
    ? { clientId: DASHBOARD_CLIENT, organizationId: request.organizationId, userId: request.userId }
    : { status: "unauthorized" };
}

/**
 * Who asks for a company in this request, before what they are there. Their session and account are
 * read fresh, so losing either applies at once.
 *
 * An AI tool's token counts only where `toolScope` names what it needs. Without it, such as where
 * something is approved or published, only a signed-in person passes.
 */
export async function getCompanyCaller({
  organizationId,
  toolScope,
}: {
  organizationId?: string;
  toolScope?: BrandScope;
}): Promise<CompanyCaller | CompanyRefusal> {
  // An untyped caller could send a filter instead of an id, which would match somebody else's company.
  if (organizationId !== undefined && !isUuid(organizationId)) {
    return { status: "notFound" };
  }

  const tool = toolScope ? await getToolCaller(toolScope, organizationId) : null;
  return tool ?? getPersonCaller(organizationId);
}
