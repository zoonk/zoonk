import { COOKIE_OPTIONS, getStateCookieName } from "@/lib/site-login";
import { siteLoginState } from "@zoonk/auth/site-login";
import { readLoginError, startOneTimeTokenLogin } from "@zoonk/core/auth/ott-login-route";
import { getSafeAppRelativePath } from "@zoonk/core/auth/ott-redirect";
import { getSignInSite } from "@zoonk/core/brands/sites/sign-in";
import { SAVE_PLAN_PARAM } from "@zoonk/core/brands/sites/sign-in-company";
import { getActiveGoalId } from "@zoonk/core/goals/get-active-goal-id";
import { getLearnerSession } from "@zoonk/core/users/get-session";
import { getSupportedLocaleFromLanguage } from "@zoonk/utils/locale";
import { MAIN_URL } from "@zoonk/utils/url";
import { isUuid } from "@zoonk/utils/uuid";
import { type NextRequest, NextResponse } from "next/server";

const LOGIN_SECONDS = 600;

/**
 * A team opens its dashboard as itself, and whoever claims a page shares nothing with whoever runs
 * it, so nobody asks them what the company may see about them.
 */
const NOT_A_CUSTOMER = /^(?:\/[a-z]{2})?\/(?:claim|dashboard|setup)(?:[/?]|$)/u;

export async function GET(request: NextRequest, { params }: RouteContext<"/[host]/[lang]/login">) {
  const [site, { lang }] = await Promise.all([getSignInSite(), params]);

  if (!site) {
    return new Response(null, { status: 404 });
  }

  const locale = getSupportedLocaleFromLanguage(lang);
  const next = getSafeAppRelativePath(request.nextUrl.searchParams.get("next")) ?? "/today";

  const error = readLoginError(request.nextUrl.searchParams);
  const learner = await getLearnerSession();
  // Someone who already has a plan here signs up to keep it.
  const saves = Boolean(learner?.user.isAnonymous && (await getActiveGoalId()));

  if (!site.custom) {
    const codeId = request.nextUrl.searchParams.get("code");

    const target =
      site.subscribed && !NOT_A_CUSTOMER.test(next)
        ? `/api/site-login?next=${encodeURIComponent(next)}`
        : next;

    return startOneTimeTokenLogin({
      callbackPath: `/auth/callback?next=${encodeURIComponent(target)}${saves ? `&${SAVE_PLAN_PARAM}=1` : ""}`,
      claimCodeId: codeId && isUuid(codeId) ? codeId : null,
      error,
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
    ...(saves && { [SAVE_PLAN_PARAM]: "1" }),
  }).toString();

  // Zoonk's login says what went wrong and waits, where going straight on would fail again unseen.
  const login = new URL(`/${locale}/login`, MAIN_URL);

  login.search = new URLSearchParams({
    error: request.nextUrl.searchParams.get("error") ?? "",
    next: destination.pathname + destination.search,
  }).toString();

  const response = NextResponse.redirect(error ? login : destination);

  response.cookies.set(getStateCookieName(state), JSON.stringify({ next, state, verifier }), {
    ...COOKIE_OPTIONS,
    maxAge: LOGIN_SECONDS,
  });

  response.headers.set("cache-control", "no-store");
  return response;
}
