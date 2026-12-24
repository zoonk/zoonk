import "server-only";
import { prisma } from "@zoonk/db";
import { API_URL } from "@zoonk/utils/url";
import { cookies, headers } from "next/headers";
import { ZOONK_TEAMS_SLUG } from "../zoonk-company";

/**
 * Stands for Zoonk's own company in place of an address. No address starts like this, so it's never
 * somebody's.
 */
export const VISITOR_PLACE = "~visitor";

export const VISITOR_CLIENT = "visitor";

/** Apart from the session cookie, which would send them to a company of theirs that isn't there. */
const COOKIE = "zoonk-visitor";
const COOKIE_DAYS = 30;
const COOKIE_SECONDS = COOKIE_DAYS * 24 * 60 * 60;

/** What limits guests by where they come from needs. Nothing else of the request goes. */
const FORWARDED = ["user-agent", "x-forwarded-for", "x-real-ip"] as const;

type Visitor = { organizationId: string; userId: string };

export async function findVisitorPlace(): Promise<string | null> {
  const ours = await prisma.organization.findUnique({
    select: { id: true },
    where: { slug: ZOONK_TEAMS_SLUG },
  });

  return ours?.id ?? null;
}

export async function readVisitor(): Promise<Visitor | null> {
  const sent = await cookies();
  const token = sent.get(COOKIE)?.value;

  if (!token) {
    return null;
  }

  const [session, organizationId] = await Promise.all([
    prisma.session.findUnique({ include: { user: true }, where: { token } }),
    findVisitorPlace(),
  ]);

  return session && organizationId && session.expiresAt > new Date() && session.user.isAnonymous
    ? { organizationId, userId: session.userId }
    : null;
}

/** At the press that starts a practice, never on a page. Only an action can call it. */
export async function startVisitor(): Promise<Visitor | null> {
  const visitor = await readVisitor();

  if (visitor) {
    return visitor;
  }

  const [{ createGuestSession }, request, jar] = await Promise.all([
    import("@zoonk/auth/native-sessions"),
    headers(),
    cookies(),
  ]);

  const forwarded = new Headers(
    FORWARDED.flatMap((name) => {
      const value = request.get(name);
      return value ? [[name, value] as [string, string]] : [];
    }),
  );

  const { token } = await createGuestSession({ headers: forwarded, requestURL: API_URL });

  jar.set(COOKIE, token, {
    httpOnly: true,
    maxAge: COOKIE_SECONDS,
    path: "/",
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
  });

  const [session, organizationId] = await Promise.all([
    prisma.session.findUnique({ where: { token } }),
    findVisitorPlace(),
  ]);

  return session && organizationId ? { organizationId, userId: session.userId } : null;
}
