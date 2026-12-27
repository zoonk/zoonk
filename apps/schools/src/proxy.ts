import { hasSessionCookie } from "@zoonk/auth/cookies";
import { SCHOOL_SESSION_COOKIE } from "@zoonk/core/schools/sessions/school-session-token";
import { rewriteTo } from "@zoonk/learner-web/i18n/rewrite-to";
import { routing } from "@zoonk/learner-web/i18n/routing";
import { proxyApiRequest } from "@zoonk/learner-web/lib/api/api-proxy";
import { DEFAULT_CURRENCY } from "@zoonk/utils/currency";
import { SUPPORTED_LOCALES } from "@zoonk/utils/locale";
import createMiddleware from "next-intl/middleware";
import { type NextRequest, NextResponse } from "next/server";
import { DEVICE_CLASSES_COOKIE } from "./lib/device-classes-cookie";
import { getVisitorCurrency } from "./lib/price-currency";

/** Each public page names its own alternates, and only `rememberLocale` saves a language. */
const localize = createMiddleware({ ...routing, alternateLinks: false, localeCookie: false });

/** `/en/…` stays as it's written, so a reader who picked English isn't sent to their browser's language. */
const localizeExplicit = createMiddleware({
  ...routing,
  alternateLinks: false,
  localeCookie: false,
  localePrefix: "always",
});

const DEFAULT_PREFIX = `/${routing.defaultLocale}`;
const HOME_PATH = new RegExp(`^/(?:${SUPPORTED_LOCALES.join("|")})?$`, "u");

/**
 * Who has a session goes to their day. A tablet that classes share opens on their numbers, so a child who
 * types our address isn't sent to read about it.
 */
function getOwnPage(cookies: NextRequest["cookies"]): "/student" | "/today" | null {
  if (hasSessionCookie(cookies) || cookies.has(SCHOOL_SESSION_COOKIE)) {
    return "/today";
  }

  return cookies.has(DEVICE_CLASSES_COOKIE) ? "/student" : null;
}

const PRICED_PATH = new RegExp(
  `^/(?<locale>${SUPPORTED_LOCALES.join("|")})(?<page>/pricing)?/?$`,
  "u",
);

/** A static page for each currency, so each is cached for everyone who pays in it and no cookie is set. */
function getPricedPathname(resolved: string, request: NextRequest): string | null {
  const { locale, page = "/home" } = PRICED_PATH.exec(resolved)?.groups ?? {};
  const currency = getVisitorCurrency(request.headers);
  return locale && currency !== DEFAULT_CURRENCY ? `/${locale}${page}/${currency}` : null;
}

/** It runs in every region ahead of the CDN's cache, far from the database, so it reads only the request. */
export default async function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;

  if (pathname.startsWith("/v1/")) {
    return proxyApiRequest(request);
  }

  const explicit = pathname === DEFAULT_PREFIX || pathname.startsWith(`${DEFAULT_PREFIX}/`);
  const response = (explicit ? localizeExplicit : localize)(request);

  // Each cookie is only a hint, and the page it leads to checks for itself.
  const opens = HOME_PATH.test(pathname) && getOwnPage(request.cookies);

  if (opens) {
    const url = new URL(
      response.headers.get("location") ??
        response.headers.get("x-middleware-rewrite") ??
        request.url,
    );

    const prefix = url.pathname.replace(/\/$/u, "");
    url.pathname = `${!explicit && prefix === DEFAULT_PREFIX ? "" : prefix}${opens}`;
    return NextResponse.redirect(url);
  }

  if (response.headers.has("location")) {
    return response;
  }

  return rewriteTo({ getPathname: getPricedPathname, request, response }) ?? response;
}

export const config = {
  matcher: ["/v1/:path*", "/((?!api|auth/callback|_next|_vercel|.*\\..*).*)"],
};
