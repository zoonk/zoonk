import { hasSessionCookie } from "@zoonk/auth/cookies";
import { dropLocaleCookie } from "@zoonk/learner-web/i18n/drop-locale-cookie";
import { routing } from "@zoonk/learner-web/i18n/routing";
import { countryToCurrency } from "@zoonk/utils/currency";
import { SUPPORTED_LOCALES } from "@zoonk/utils/locale";
import { getRequestCountry } from "@zoonk/utils/locale-request";
import createMiddleware from "next-intl/middleware";
import { type NextRequest, NextResponse } from "next/server";
import { MY_COMPANY_PATH } from "./lib/company-paths";
import { OTHER_CURRENCIES, SITE_PATHS, getCurrencyPath } from "./lib/site-paths";

/** Each public page names its own alternates. */
const localize = createMiddleware({ ...routing, alternateLinks: false });

/** `/en/…` stays as it's written, so a reader who picked English isn't sent to their browser's language. */
const localizeExplicit = createMiddleware({
  ...routing,
  alternateLinks: false,
  localeCookie: false,
  localePrefix: "always",
});

const DEFAULT_PREFIX = `/${routing.defaultLocale}`;
const HOME_PATH = new RegExp(`^/(?:${SUPPORTED_LOCALES.join("|")})?$`, "u");

const LOCALIZED_PATH = new RegExp(
  `^/(?<locale>${SUPPORTED_LOCALES.join("|")})(?<path>/[^/]+)?/?$`,
  "u",
);

function getPathInCurrency(pathname: string, headers: Headers): string | null {
  const { locale, path = "/" } = LOCALIZED_PATH.exec(pathname)?.groups ?? {};
  const visitor = countryToCurrency(getRequestCountry(headers));
  const currency = OTHER_CURRENCIES.find((other) => other === visitor);
  const page = SITE_PATHS.find((sitePath) => sitePath === path);

  return locale && currency && page
    ? `/${locale}${getCurrencyPath({ currency, path: page })}`
    : null;
}

/** `/c` alone leads to somebody's own company, and answers for itself. */
const COMPANY_PAGE = new RegExp(
  `^/(?<locale>${SUPPORTED_LOCALES.join("|")})${MY_COMPANY_PATH}/`,
  "u",
);

function getPathSignedOut({ cookies, method }: NextRequest, pathname: string): string | null {
  const locale = COMPANY_PAGE.exec(pathname)?.groups?.locale;
  return locale && method === "GET" && !hasSessionCookie(cookies) ? `/${locale}/signed-out` : null;
}

/** It runs in every region ahead of the CDN's cache, far from the database, so it reads only the request. */
export default function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const explicit = pathname === DEFAULT_PREFIX || pathname.startsWith(`${DEFAULT_PREFIX}/`);
  const response = (explicit ? localizeExplicit : localize)(request);
  dropLocaleCookie(response);

  // The cookie is only a hint; the page it leads to checks the session itself.
  if (HOME_PATH.test(pathname) && hasSessionCookie(request.cookies)) {
    const home = new URL(
      response.headers.get("location") ??
        response.headers.get("x-middleware-rewrite") ??
        request.url,
    );

    const prefix = home.pathname.replace(/\/$/u, "");
    home.pathname = `${!explicit && prefix === DEFAULT_PREFIX ? "" : prefix}${MY_COMPANY_PATH}`;
    return NextResponse.redirect(home);
  }

  if (response.headers.has("location")) {
    return response;
  }

  const url = new URL(response.headers.get("x-middleware-rewrite") ?? request.url);

  const instead =
    getPathInCurrency(url.pathname, request.headers) ?? getPathSignedOut(request, url.pathname);

  if (!instead) {
    return response;
  }

  url.pathname = instead;
  const headers = new Headers(response.headers);
  headers.delete("x-middleware-next");
  return NextResponse.rewrite(url, { headers });
}

/**
 * Next reads this while it builds, so nothing here can be imported. A signed-in person's company pages
 * skip the proxy, whose server would have to start before the page's: `next.config.ts` says which
 * language an address without one is in.
 */
export const config = {
  matcher: [
    "/((?!api|auth/callback|_next|_vercel|(?:(?:en|es|pt|fr|de|it|ja|ko|tr|pl)/)?c/|.*\\..*).*)",
    // Signed out, they lead to the page that asks to log in.
    {
      missing: [
        { key: "__Secure-better-auth.session_token", type: "cookie" },
        { key: "better-auth.session_token", type: "cookie" },
      ],
      source: "/:locale(en|es|pt|fr|de|it|ja|ko|tr|pl)?/c/:path+",
    },
    // A Server Action answers in the language the proxy names.
    {
      has: [{ key: "next-action", type: "header" }],
      source: "/:locale(en|es|pt|fr|de|it|ja|ko|tr|pl)?/c/:path+",
    },
    // Nobody picked a language yet, and the browser's first isn't English, or has a weight to compare.
    // Chrome names none in what a page still sends while somebody leaves it, and none means English here too.
    {
      has: [{ key: "accept-language", type: "header" }],
      missing: [
        { key: "ZOONK_LOCALE", type: "cookie", value: "en|es|pt|fr|de|it|ja|ko|tr|pl" },
        { key: "accept-language", type: "header", value: "en(?:-\\w+)*(?:,.*)?" },
      ],
      source: "/c/:path+",
    },
  ],
};
