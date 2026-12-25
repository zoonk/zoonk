import { STATE_COOKIE, signIn } from "@/lib/site-login";
import { authFailure, verifyOneTimeTokenCallback } from "@zoonk/core/auth/ott-callback";
import { getSafeAppRelativePath } from "@zoonk/core/auth/ott-redirect";
import { getSignInSite } from "@zoonk/core/brands/sites/get-site";
import { completeSiteSignIn } from "@zoonk/core/brands/sites/sign-in";
import { safeAsync } from "@zoonk/utils/error";
import { getString, parseJsonOrNull } from "@zoonk/utils/json";
import { reportFailure } from "@zoonk/utils/logger";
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
    return authFailure(request);
  }

  const { data: token, error } = await safeAsync(() => completeSiteSignIn({ code, verifier }));

  if (error) {
    reportFailure("Finishing a sign-in failed", { error });
  }

  if (!token) {
    return authFailure(request, error ? "failed" : "auth");
  }

  const next = getSafeAppRelativePath(getString(state, "next")) ?? "/today";
  const response = NextResponse.redirect(new URL(next, `https://${site.hostname}`));
  response.cookies.set(STATE_COOKIE, "", { httpOnly: true, maxAge: 0, path: "/", secure: true });
  return signIn(response, token);
}
