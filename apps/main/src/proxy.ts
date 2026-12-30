import { hasSessionCookie } from "@zoonk/auth/cookies";
import { routing } from "@zoonk/learner-web/i18n/routing";
import { MARKDOWN_TYPE, hasMarkdown } from "@zoonk/page-markdown/site";
import { DEFAULT_CURRENCY } from "@zoonk/utils/currency";
import { DEFAULT_LOCALE, SUPPORTED_LOCALES } from "@zoonk/utils/locale";
import { SITE_URL } from "@zoonk/utils/url";
import createMiddleware from "next-intl/middleware";
import { type NextRequest, NextResponse } from "next/server";
import { proxyApiRequest } from "./lib/api-proxy";
import { getBillingCurrency } from "./lib/billing-currency";
import { getCourseCopyPathname } from "./lib/course-copy-path";
import { getPersonPathname } from "./lib/people/person-path";
import { MARKDOWN_SITE } from "./lib/public/markdown-site";

const localizedMiddleware = createMiddleware(routing);

const explicitMiddleware = createMiddleware({
  ...routing,
  alternateLinks: false,
  localeCookie: false,
  localePrefix: "always",
});

const DEFAULT_PREFIX = `/${DEFAULT_LOCALE}`;
const HOME_PATH = new RegExp(`^/(?:${SUPPORTED_LOCALES.join("|")})?$`, "u");

const CATALOG_PATH = new RegExp(
  `^/(?:(?:${SUPPORTED_LOCALES.join("|")})/)?b/[^/]+/c/[^/]+(?:/|$)`,
  "u",
);

/**
 * next-intl's middleware would save the language whenever a page opens in another one; only
 * `rememberLocale` may. It's the only cookie the middleware sets, so its cookie headers go.
 */
function dropLocaleCookie(response: NextResponse) {
  response.headers.delete("set-cookie");
  response.headers.delete("x-middleware-set-cookie");
}

/** Somebody's page is in the language they wrote it in, and says so itself. */
const PERSON_PATH = new RegExp(`^/(?:(?:${SUPPORTED_LOCALES.join("|")})/)?@`, "u");

const PRICING_PATH = new RegExp(`^/(?<locale>${SUPPORTED_LOCALES.join("|")})/pricing/?$`, "u");

/** The variant names `/pricing` as canonical with its own alternates, so next-intl's for its address go. */
const PRICING_VARIANT_PATH = new RegExp(
  `^/(?:(?:${SUPPORTED_LOCALES.join("|")})/)?pricing/[^/]+/?$`,
  "u",
);

/** A page's Markdown gets its `Link` in `next.config.ts`, which this response's would replace. */
function namesItsOwnLinks({ headers, nextUrl: { pathname } }: NextRequest): boolean {
  const asksForMarkdown = headers.get("accept")?.includes(MARKDOWN_TYPE) ?? false;

  return (
    (asksForMarkdown && hasMarkdown(MARKDOWN_SITE, pathname)) ||
    CATALOG_PATH.test(pathname) ||
    PERSON_PATH.test(pathname) ||
    PRICING_VARIANT_PATH.test(pathname)
  );
}

/** Moves an answered request to another page at the same address, keeping next-intl's headers. */
function rewriteTo({
  getPathname,
  request,
  response,
}: {
  getPathname: (resolved: string, request: NextRequest) => string | null;
  request: NextRequest;
  response: NextResponse;
}): NextResponse | null {
  const resolvedUrl = new URL(response.headers.get("x-middleware-rewrite") ?? request.url);
  const pathname = getPathname(resolvedUrl.pathname, request);

  if (!pathname) {
    return null;
  }

  resolvedUrl.pathname = pathname;

  const headers = new Headers(response.headers);
  headers.delete("x-middleware-next");

  return NextResponse.rewrite(resolvedUrl, { headers });
}

/** A static variant per currency, so each is cached for everyone billed in it and no cookie is set. */
function getPricingPathname(resolved: string, request: NextRequest): string | null {
  const locale = PRICING_PATH.exec(resolved)?.groups?.locale;
  const currency = getBillingCurrency(request.headers);

  return locale && currency !== DEFAULT_CURRENCY ? `/${locale}/pricing/${currency}` : null;
}

/**
 * Vercel runs it in every region ahead of the CDN cache, far from the database, so it reads only
 * the request. UI-language variants of a course slug aren't translated editions, so next-intl's
 * automatic alternates don't apply.
 */
export default async function proxy(request: NextRequest) {
  if (request.nextUrl.pathname === "/v1" || request.nextUrl.pathname.startsWith("/v1/")) {
    return proxyApiRequest(request);
  }

  const { pathname } = request.nextUrl;
  const explicit = pathname === DEFAULT_PREFIX || pathname.startsWith(`${DEFAULT_PREFIX}/`);
  const response = explicit ? explicitMiddleware(request) : localizedMiddleware(request);
  dropLocaleCookie(response);

  // The cookie is only a routing hint; Learn checks the session itself.
  if (HOME_PATH.test(request.nextUrl.pathname) && hasSessionCookie(request.cookies)) {
    const resolvedUrl = new URL(
      response.headers.get("location") ??
        response.headers.get("x-middleware-rewrite") ??
        request.url,
    );

    const prefix = resolvedUrl.pathname.replace(/\/$/u, "");
    resolvedUrl.pathname = `${!explicit && prefix === DEFAULT_PREFIX ? "" : prefix}/learn`;
    return NextResponse.redirect(resolvedUrl);
  }

  if (namesItsOwnLinks(request)) {
    response.headers.delete("link");
  } else if (explicit && !pathname.startsWith(`${DEFAULT_PREFIX}/map/`)) {
    // Courses, published maps and pricing variants name their own canonical in the page.
    const path = pathname.slice(DEFAULT_PREFIX.length) || "/";
    response.headers.set("link", `<${SITE_URL}${path}>; rel="canonical"`);
  }

  if (response.headers.has("location")) {
    return response;
  }

  return (
    rewriteTo({ getPathname: getCourseCopyPathname, request, response }) ??
    rewriteTo({ getPathname: getPersonPathname, request, response }) ??
    rewriteTo({ getPathname: getPricingPathname, request, response }) ??
    response
  );
}

export const config = {
  matcher: [
    "/v1/:path*",
    "/((?!api|auth/apple|auth/callback|_next|_vercel|\\.well-known/workflow|149e9513-01fa-4fb0-aad4-566afd725d1b/2d206a39-8ed7-437e-a3be-862e0f06eea3|.*\\..*).*)",
  ],
};
