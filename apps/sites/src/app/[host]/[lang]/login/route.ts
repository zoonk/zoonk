import { COOKIE_OPTIONS, STATE_COOKIE } from "@/lib/site-login";
import { siteLoginState } from "@zoonk/auth/site-login";
import { startOneTimeTokenLogin } from "@zoonk/core/auth/ott-login-route";
import { getSafeAppRelativePath } from "@zoonk/core/auth/ott-redirect";
import { getSignInSite } from "@zoonk/core/brands/sites/sign-in";
import { getSupportedLocaleFromLanguage } from "@zoonk/utils/locale";
import { MAIN_URL } from "@zoonk/utils/url";
import { type NextRequest, NextResponse } from "next/server";

const LOGIN_SECONDS = 600;

/** A team opens its dashboard as itself, so nobody asks it what the company may see about it. */
const DASHBOARD = /^(?:\/[a-z]{2})?\/dashboard(?:[/?]|$)/u;

export async function GET(request: NextRequest, { params }: RouteContext<"/[host]/[lang]/login">) {
  const [site, { lang }] = await Promise.all([getSignInSite(), params]);

  if (!site) {
    return new Response(null, { status: 404 });
  }

  const locale = getSupportedLocaleFromLanguage(lang);
  const next = getSafeAppRelativePath(request.nextUrl.searchParams.get("next")) ?? "/today";

  if (!site.custom) {
    const target =
      site.subscribed && !DASHBOARD.test(next)
        ? `/api/site-login?next=${encodeURIComponent(next)}`
        : next;

    return startOneTimeTokenLogin({
      callbackPath: `/auth/callback?next=${encodeURIComponent(target)}`,
      expired: request.nextUrl.searchParams.has("error"),
      locale,
      request,
    });
  }

  const { challenge, state, verifier } = siteLoginState();
  const destination = new URL("/api/site-login", MAIN_URL);

  destination.search = new URLSearchParams({
    challenge,
    host: site.hostname,
    locale,
    state,
  }).toString();

  const response = NextResponse.redirect(destination);

  response.cookies.set(STATE_COOKIE, JSON.stringify({ next, state, verifier }), {
    ...COOKIE_OPTIONS,
    maxAge: LOGIN_SECONDS,
  });

  response.headers.set("cache-control", "no-store");
  return response;
}
