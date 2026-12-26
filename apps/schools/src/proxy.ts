import { hasSessionCookie } from "@zoonk/auth/cookies";
import { SCHOOL_SESSION_COOKIE } from "@zoonk/core/schools/sessions/school-session-token";
import { routing } from "@zoonk/learner-web/i18n/routing";
import { SUPPORTED_LOCALES } from "@zoonk/utils/locale";
import createMiddleware from "next-intl/middleware";
import { type NextRequest, NextResponse } from "next/server";
import { DEVICE_CLASSES_COOKIE } from "./lib/device-classes-cookie";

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

/** It runs in every region ahead of the CDN's cache, far from the database, so it reads only the request. */
export default function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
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

  return response;
}

export const config = { matcher: ["/((?!api|auth/callback|_next|_vercel|.*\\..*).*)"] };
