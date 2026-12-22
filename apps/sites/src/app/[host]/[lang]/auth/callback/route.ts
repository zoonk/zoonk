import { STATE_COOKIE, signIn } from "@/lib/site-login";
import { verifyOneTimeTokenCallback } from "@zoonk/core/auth/ott-callback";
import { getSafeAppRelativePath } from "@zoonk/core/auth/ott-redirect";
import { completeSiteSignIn, getSignInSite } from "@zoonk/core/brands/sites/sign-in";
import { getString, parseJsonOrNull } from "@zoonk/utils/json";
import { type NextRequest, NextResponse } from "next/server";

export async function GET(request: NextRequest) {
  const site = await getSignInSite();

  if (!site) {
    return new Response(null, { status: 404 });
  }

  if (!site.custom) {
    return verifyOneTimeTokenCallback(request);
  }

  const params = request.nextUrl.searchParams;
  const code = params.get("code");
  const saved = request.cookies.get(STATE_COOKIE)?.value;
  const state: unknown = saved ? parseJsonOrNull(saved) : null;
  const verifier = getString(state, "verifier");

  if (
    !code ||
    !verifier ||
    !params.get("state") ||
    getString(state, "state") !== params.get("state")
  ) {
    return new Response(null, { status: 400 });
  }

  const token = await completeSiteSignIn({ code, verifier });

  if (!token) {
    return new Response(null, { status: 401 });
  }

  const next = getSafeAppRelativePath(getString(state, "next")) ?? "/today";
  const response = NextResponse.redirect(new URL(next, `https://${site.hostname}`));
  response.cookies.set(STATE_COOKIE, "", { httpOnly: true, maxAge: 0, path: "/", secure: true });
  return signIn(response, token);
}
