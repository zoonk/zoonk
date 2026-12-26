import "server-only";
import { auth } from "@zoonk/auth";
import { getAuthError } from "@zoonk/auth/errors";
import { safeAsync } from "@zoonk/utils/error";
import { LOCALE_COOKIE } from "@zoonk/utils/locale";
import { getLocaleFromRequest } from "@zoonk/utils/locale-request";
import { reportFailure } from "@zoonk/utils/logger";
import { type NextRequest, after } from "next/server";
import { trackLearnerEvents } from "../analytics/track-learner-event";
import { getSafeAppRelativePath } from "./ott-redirect";
import { EARLIER_LOGIN_STATE_COOKIE, getLoginStateCookieName } from "./ott-state";

const AUTH_SUCCESS_REDIRECT = "/";

/**
 * A date, since Next drops `Max-Age=0` when it adds the session's cookies, and the cookie stays
 * (https://github.com/vercel/edge-runtime/issues/1155).
 */
function getExpiredCookie(name: string): string {
  return `${name}=; Expires=${new Date(0).toUTCString()}; Path=/; SameSite=Lax`;
}

function getSafeNextPath(request: NextRequest): string | null {
  return getSafeAppRelativePath(request.nextUrl.searchParams.get("next"));
}

function getAuthErrorRedirect(request: NextRequest, error: "auth" | "failed"): string {
  const params = new URLSearchParams({ error });
  const nextPath = getSafeNextPath(request);

  if (nextPath) {
    params.set("next", nextPath);
  }

  return `/login?${params.toString()}`;
}

/** Back to login with its notice: Zoonk's login waits for a press there, so a failing login can't loop. */
export function authFailure(request: NextRequest, error: "auth" | "failed" = "auth"): Response {
  return new Response(null, {
    headers: { Location: getAuthErrorRedirect(request, error) },
    status: 302,
  });
}

/** The cookie this browser got when it started the login, or nothing when another browser did. */
function findLoginStateCookie(request: NextRequest): string | null {
  const state = request.nextUrl.searchParams.get("state");

  if (!state) {
    return null;
  }

  return (
    [getLoginStateCookieName(state), EARLIER_LOGIN_STATE_COOKIE].find(
      (name) => request.cookies.get(name)?.value === state,
    ) ?? null
  );
}

export async function verifyOneTimeTokenCallback(request: NextRequest): Promise<Response> {
  const stateCookie = findLoginStateCookie(request);

  if (!stateCookie) {
    return authFailure(request);
  }

  const response = await finishLogin(request);
  response.headers.append("set-cookie", getExpiredCookie(stateCookie));
  return response;
}

async function finishLogin(request: NextRequest): Promise<Response> {
  const token = request.nextUrl.searchParams.get("token");

  if (!token) {
    return authFailure(request);
  }

  const { data: verified, error } = await safeAsync(() =>
    auth.api.verifyOneTimeToken({ body: { token }, headers: request.headers, returnHeaders: true }),
  );

  if (error) {
    if (getAuthError(error)) {
      return authFailure(request);
    }

    // What a guest made is moved in one transaction, so it's still theirs for the next try.
    reportFailure("Finishing a sign-in failed", { error });
    return authFailure(request, "failed");
  }

  const headers = new Headers({ Location: getSafeNextPath(request) ?? AUTH_SUCCESS_REDIRECT });

  for (const cookie of verified.headers.getSetCookie()) {
    headers.append("set-cookie", cookie);
  }

  const locale = getLocaleFromRequest({
    acceptLanguage: request.headers.get("accept-language"),
    cookieLocale: request.cookies.get(LOCALE_COOKIE)?.value,
  });

  after(() =>
    trackLearnerEvents({
      events: [{ name: "Sign In Completed" }],
      locale,
      userId: verified.response.user.id,
    }),
  );

  return new Response(null, { headers, status: 302 });
}
