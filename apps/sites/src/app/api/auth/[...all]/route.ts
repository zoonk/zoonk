import { signIn } from "@/lib/site-login";
import { auth } from "@zoonk/auth";
import { toNextJsHandler } from "@zoonk/auth/next";
import { NO_SESSION_HINT, SESSION_HINT_COOKIE } from "@zoonk/auth/session-hint";
import { getSignInSite } from "@zoonk/core/brands/sites/get-site";
import { SITE_COOKIE } from "@zoonk/core/brands/sites/request";
import { siteGuest, siteSignOut } from "@zoonk/core/brands/sites/sign-in";
import { getLearnerSession } from "@zoonk/core/users/get-session";
import { type NextRequest, NextResponse } from "next/server";

const { GET: readSession, POST: changeSession } = toNextJsHandler(auth);
const READ = "/api/auth/get-session";
const GUEST = "/api/auth/sign-in/anonymous";
const EXIT = "/api/auth/sign-out";

export async function GET(request: NextRequest) {
  const site = await getSignInSite();

  if (!site || request.nextUrl.pathname !== READ) {
    return new Response(null, { status: 404 });
  }

  if (!site.custom) {
    return readSession(request);
  }

  const learner = await getLearnerSession();

  return NextResponse.json(
    learner ? { session: { ...learner.session, token: "" }, user: learner.user } : null,
    { headers: { "cache-control": "no-store" } },
  );
}

export async function POST(request: NextRequest) {
  const site = await getSignInSite();
  const path = request.nextUrl.pathname;

  if (!site || (path !== GUEST && path !== EXIT)) {
    return new Response(null, { status: 404 });
  }

  if (!site.custom) {
    return changeSession(request);
  }

  if (path === GUEST) {
    const guest = await siteGuest();

    return guest
      ? signIn(NextResponse.json({ token: "", user: guest.user }), guest.token)
      : new Response(null, { status: 403 });
  }

  await siteSignOut();
  const response = NextResponse.json({ success: true });
  response.cookies.set(SITE_COOKIE, "", { httpOnly: true, maxAge: 0, path: "/", secure: true });
  response.cookies.set(SESSION_HINT_COOKIE, NO_SESSION_HINT, { path: "/", secure: true });
  return response;
}
