import "server-only";
import { SUPPORTED_LOCALES, type SupportedLocale } from "@zoonk/utils/locale";
import { getRequestCountry } from "@zoonk/utils/locale-request";
import { type AuthLoginError, buildAuthLoginUrl, buildClaimCodeUrl } from "@zoonk/utils/origin";
import {
  USAGE_DATA_COOKIE,
  parseUsageDataCookie,
  resolveUsageDataSharing,
} from "@zoonk/utils/usage-data";
import { type NextRequest } from "next/server";
import { getRouterPayloadFallback } from "../navigation/document-route";
import { getSafeAppRelativePath } from "./ott-redirect";
import {
  ONE_TIME_TOKEN_LOGIN_STATE_COOKIE,
  ONE_TIME_TOKEN_LOGIN_STATE_MAX_AGE_SECONDS,
  addLoginStateToCallbackUrl,
  createLoginState,
} from "./ott-state";

function getFirstHeaderValue({ name, request }: { name: string; request: Request }) {
  return request.headers.get(name)?.split(",")[0]?.trim() || null;
}

/** Forwarded headers identify the browser origin behind proxies; the callback must return to its state cookie. */
export function getBrowserOrigin(request: Request): string {
  const url = new URL(request.url);

  const host =
    getFirstHeaderValue({ name: "x-forwarded-host", request }) ?? request.headers.get("host");

  const protocol =
    getFirstHeaderValue({ name: "x-forwarded-proto", request }) ?? url.protocol.replace(":", "");

  return host ? `${protocol}://${host}` : url.origin;
}

/** Signing in never comes back to signing in. */
const SIGN_IN_PAGE = new RegExp(
  `^/(?:(?:${SUPPORTED_LOCALES.join("|")})/)?(?:api|auth|login)(?:/|$)`,
  "u",
);

/** The app's own page the browser was on, which it sends as Referer. */
function getReferrerPath(request: Request): string | null {
  const referrer = request.headers.get("referer");

  if (!referrer || !URL.canParse(referrer)) {
    return null;
  }

  const { origin, pathname, search } = new URL(referrer);

  if (origin !== new URL(getBrowserOrigin(request)).origin || SIGN_IN_PAGE.test(pathname)) {
    return null;
  }

  return getSafeAppRelativePath(`${pathname}${search}`);
}

/**
 * Where signing in comes back to: the page the link names (`next`), else the page the person left.
 * Null when neither is a page of this app.
 */
export function getLoginReturnPath(request: NextRequest): string | null {
  const { searchParams } = request.nextUrl;

  return searchParams.has("next")
    ? getSafeAppRelativePath(searchParams.get("next"))
    : getReferrerPath(request);
}

/** The callback needs the cookie outside `/login`; scripts never need access. */
function getLoginStateCookie({ secure, state }: { secure: boolean; state: string }): string {
  return [
    `${ONE_TIME_TOKEN_LOGIN_STATE_COOKIE}=${state}`,
    `Max-Age=${ONE_TIME_TOKEN_LOGIN_STATE_MAX_AGE_SECONDS}`,
    "Path=/",
    "SameSite=Lax",
    "HttpOnly",
    ...(secure ? ["Secure"] : []),
  ].join("; ");
}

/** What Main decided for this visitor, so sign-in records the same way: its country's cookie never reaches the API. */
export function getUsageDataSharing(request: NextRequest): boolean | null {
  return resolveUsageDataSharing({
    choice: parseUsageDataCookie(request.cookies.get(USAGE_DATA_COOKIE)?.value),
    country: getRequestCountry(request.headers),
  });
}

/** What the callback sent back to `/login` with, so the login says it and waits for a press. */
export function readLoginError(searchParams: URLSearchParams): AuthLoginError | null {
  const error = searchParams.get("error");

  if (error === "failed") {
    return "failed";
  }

  return error === "auth" ? "expired" : null;
}

/**
 * A route-based login binds state only on a document navigation, including a Link's document
 * fallback. `shareUsageData` comes only from the app that keeps the visitor's choice (Main).
 * `claimCodeId` is a code already mailed for a company's page, which opens its own screen.
 */
export function startOneTimeTokenLogin({
  callbackPath,
  claimCodeId = null,
  error = null,
  locale,
  request,
  shareUsageData = null,
}: {
  callbackPath: string;
  claimCodeId?: string | null;
  error?: AuthLoginError | null;
  locale: SupportedLocale;
  request: NextRequest;
  shareUsageData?: boolean | null;
}): Response {
  const routerFallback = getRouterPayloadFallback(request);

  if (routerFallback) {
    return routerFallback;
  }

  const origin = getBrowserOrigin(request);
  const state = createLoginState();
  const returnUrl = new URL(callbackPath, origin);
  const callbackUrl = addLoginStateToCallbackUrl({ callbackUrl: returnUrl.toString(), state });

  const headers = new Headers({
    "Cache-Control": "no-store",
    Location: claimCodeId
      ? buildClaimCodeUrl({ callbackUrl, codeId: claimCodeId, locale })
      : buildAuthLoginUrl({ callbackUrl, error, locale, shareUsageData }),
  });

  headers.append("set-cookie", getLoginStateCookie({ secure: origin.startsWith("https:"), state }));

  return new Response(null, { headers, status: 307 });
}
