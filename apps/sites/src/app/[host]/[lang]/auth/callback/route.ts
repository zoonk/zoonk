import { EARLIER_STATE_COOKIE, getStateCookieName, signIn } from "@/lib/site-login";
import { authFailure, verifyOneTimeTokenCallback } from "@zoonk/core/auth/ott-callback";
import { getSafeAppRelativePath } from "@zoonk/core/auth/ott-redirect";
import { getSignInSite } from "@zoonk/core/brands/sites/get-site";
import { completeSiteSignIn } from "@zoonk/core/brands/sites/sign-in";
import { safeAsync } from "@zoonk/utils/error";
import { getString, parseJsonOrNull } from "@zoonk/utils/json";
import { reportFailure } from "@zoonk/utils/logger";
import { type NextRequest, NextResponse } from "next/server";

/** What this browser kept when it started the login, or nothing when another browser did. */
function findStartedLogin(request: NextRequest) {
  const state = request.nextUrl.searchParams.get("state");

  if (!state) {
    return null;
  }

  return (
    [getStateCookieName(state), EARLIER_STATE_COOKIE]
      .map((cookie) => ({
        cookie,
        saved: parseJsonOrNull(request.cookies.get(cookie)?.value ?? ""),
      }))
      .find(({ saved }) => getString(saved, "state") === state) ?? null
  );
}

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
  const login = findStartedLogin(request);
  const verifier = getString(login?.saved, "verifier");

  if (!code || !login || !verifier) {
    return authFailure(request);
  }

  const { data: token, error } = await safeAsync(() => completeSiteSignIn({ code, verifier }));

  if (error) {
    reportFailure("Finishing a sign-in failed", { error });
  }

  if (!token) {
    return authFailure(request, error ? "failed" : "auth");
  }

  const next = getSafeAppRelativePath(getString(login.saved, "next")) ?? "/today";
  const response = NextResponse.redirect(new URL(next, `https://${site.hostname}`));
  response.cookies.delete({ httpOnly: true, name: login.cookie, path: "/", secure: true });
  return signIn(response, token);
}
