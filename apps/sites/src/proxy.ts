import { getSessionCookieName } from "@zoonk/auth/cookies";
import { hostnameOf, siteAddress } from "@zoonk/core/brands/sites/host";
import {
  PREVIEW_COOKIE,
  PREVIEW_HEADER,
  SITE_COOKIE,
  STAFF_VIEW_PARAM,
  siteHeaders,
} from "@zoonk/core/brands/sites/request";
import { LOCALE_HEADER, routing } from "@zoonk/learner-web/i18n/routing";
import { getApiDeploymentHeaders } from "@zoonk/utils/api-deployment";
import { API_URL, MAIN_URL } from "@zoonk/utils/url";
import createMiddleware from "next-intl/middleware";
import { NextRequest, NextResponse } from "next/server";
import { FIRST_OPEN_COOKIE, FIRST_OPEN_SECONDS } from "./lib/first-open/first-open-cookie";
import { isLearnerOperation } from "./lib/learner-api";
import { PATH_HEADER } from "./lib/path-header";
import { PRIVATE_PAGE_COOKIE } from "./lib/private-page-hint";

const localize = createMiddleware({ ...routing, alternateLinks: false, localeCookie: false });

/** `/en/…` stays as it's written, so a reader who picked English isn't sent to their browser's language. */
const localizeExplicit = createMiddleware({
  ...routing,
  alternateLinks: false,
  localeCookie: false,
  localePrefix: "always",
});

/** Each company has its own, so the files Next.js would write for the whole app don't fit. */
const CRAWLER_ROUTES = new Map([
  ["/robots.txt", "/api/robots"],
  ["/sitemap.xml", "/api/sitemap"],
]);

const DEFAULT_PREFIX = `/${routing.defaultLocale}`;

const PRIVATE_LINK = /^(?:\/[a-z]{2})?\/open\/(?<key>[\w-]{16,128})$/u;

const PERMANENT = 308;

/** The page reads whose site it is from the request, never from its path. */
const SITE_SEGMENT = "site";
const SAFE_METHODS = new Set(["GET", "HEAD", "OPTIONS"]);

function missing() {
  return new NextResponse(null, { status: 404 });
}

/** Better Auth's own cookie, which only `name.zoonk.app` has; every other cookie stays out of the API. */
function readAccountCookie(request: NextRequest) {
  const cookie = [true, false]
    .map((secure) => request.cookies.get(getSessionCookieName({ secure })))
    .find((found) => found !== undefined);

  return cookie && `${cookie.name}=${encodeURIComponent(cookie.value)}`;
}

async function proxyApi(
  request: NextRequest,
  { hostname, slug }: NonNullable<ReturnType<typeof siteAddress>>,
) {
  const { pathname, search } = request.nextUrl;

  if (!isLearnerOperation(pathname, request.method)) {
    return missing();
  }

  const headers = new Headers();
  const token = request.cookies.get(SITE_COOKIE)?.value;

  for (const name of ["content-type", "accept", "accept-language", "user-agent"]) {
    const value = request.headers.get(name);

    if (value) {
      headers.set(name, value);
    }
  }

  const previewKey = request.cookies.get(PREVIEW_COOKIE)?.value;

  if (previewKey) {
    headers.set(PREVIEW_HEADER, previewKey);
  }

  const authorization = token ? `Bearer ${token}` : request.headers.get("authorization");

  if (authorization) {
    headers.set("authorization", authorization);
  }

  const account = slug && readAccountCookie(request);

  if (account) {
    headers.set("cookie", account);
    // The API takes a cookie's writes from its own origin; this proxy already refused another site's.
    headers.set("origin", new URL(API_URL).origin);
  }

  const deployment = await getApiDeploymentHeaders();

  for (const [name, value] of Object.entries({ ...deployment, ...siteHeaders(hostname) })) {
    headers.set(name, value);
  }

  return NextResponse.rewrite(new URL(pathname + search, API_URL), { request: { headers } });
}

function getAddress({
  authority,
  host,
  request,
}: {
  authority: string;
  host: string | null;
  request: NextRequest;
}) {
  const preview =
    process.env.VERCEL_ENV === "preview" &&
    (host?.endsWith("-zoonk.vercel.app") || host === "sites.zoonk.dev");

  const switched = preview && request.nextUrl.searchParams.get("site");

  const slug = switched || request.cookies.get("preview-site")?.value;
  const previewHost = slug ? `${slug}.zoonk.app` : "";
  const address = siteAddress(preview ? previewHost : authority);

  return { address, switched };
}

export default function proxy(request: NextRequest) {
  if (request.nextUrl.pathname === "/api/cache/tags") {
    return NextResponse.next();
  }

  const authority = request.headers.get("host") ?? request.nextUrl.host;
  const host = hostnameOf(authority);

  if (host === "www.zoonk.app" && request.nextUrl.pathname === "/login") {
    return NextResponse.redirect(new URL("/companies", MAIN_URL));
  }

  if (host === "zoonk.app" || host === "www.zoonk.app") {
    return NextResponse.redirect("https://brands.zoonk.com", PERMANENT);
  }

  const { address, switched } = getAddress({ authority, host, request });
  const { pathname } = request.nextUrl;

  if (!address || /%(?:2f|5c|25)/iu.test(pathname)) {
    return missing();
  }

  const origin = `${request.nextUrl.protocol}//${authority}`;

  if (!SAFE_METHODS.has(request.method) && request.headers.get("origin") !== origin) {
    return new NextResponse(null, { status: 403 });
  }

  if (switched) {
    const url = new URL(pathname + request.nextUrl.search, origin);
    url.searchParams.delete("site");
    const response = NextResponse.redirect(url);

    response.cookies.set("preview-site", switched, {
      httpOnly: true,
      path: "/",
      sameSite: "lax",
      secure: true,
    });

    return response;
  }

  const key = address.slug && PRIVATE_LINK.exec(pathname)?.groups?.key;

  if (key) {
    return openPrivatePage({ key, origin, request });
  }

  if (pathname.startsWith("/v1/")) {
    return proxyApi(request, address);
  }

  return routeSite({ authority, hostname: address.hostname, request });
}

/**
 * A page's private link. Its key goes into a cookie and out of the address at once: every read of
 * the page checks it, so nothing has to start here first.
 */
function openPrivatePage({
  key,
  origin,
  request,
}: {
  key: string;
  origin: string;
  request: NextRequest;
}) {
  const response = NextResponse.redirect(new URL("/", origin), {
    headers: {
      "cache-control": "no-store",
      "referrer-policy": "no-referrer",
      "x-robots-tag": "noindex",
    },
    status: 303,
  });

  const cookie = {
    path: "/",
    sameSite: "lax",
    secure: request.nextUrl.protocol === "https:",
  } as const;

  response.cookies.set(PREVIEW_COOKIE, key, { ...cookie, httpOnly: true });
  response.cookies.set(PRIVATE_PAGE_COOKIE, "1", cookie);

  if (!request.nextUrl.searchParams.has(STAFF_VIEW_PARAM)) {
    response.cookies.set(FIRST_OPEN_COOKIE, "1", {
      ...cookie,
      httpOnly: true,
      maxAge: FIRST_OPEN_SECONDS,
    });
  }

  return response;
}

function routeSite({
  authority,
  hostname,
  request,
}: {
  authority: string;
  hostname: string;
  request: NextRequest;
}) {
  const { pathname } = request.nextUrl;
  const headers = new Headers(request.headers);
  headers.delete(PREVIEW_HEADER);
  headers.set("x-forwarded-host", authority);
  headers.set("x-forwarded-proto", request.nextUrl.protocol.slice(0, -1));

  for (const [name, value] of Object.entries(siteHeaders(hostname))) {
    headers.set(name, value);
  }

  if (pathname.startsWith("/api/")) {
    return NextResponse.next({ request: { headers } });
  }

  const crawlerRoute = CRAWLER_ROUTES.get(pathname);

  if (crawlerRoute) {
    return NextResponse.rewrite(new URL(crawlerRoute, request.url), { request: { headers } });
  }

  headers.set(PATH_HEADER, pathname + request.nextUrl.search);

  const explicit = pathname === DEFAULT_PREFIX || pathname.startsWith(`${DEFAULT_PREFIX}/`);

  const localized = (explicit ? localizeExplicit : localize)(
    new NextRequest(request.url, { headers }),
  );

  if (localized.headers.has("location")) {
    return localized;
  }

  const url = new URL(localized.headers.get("x-middleware-rewrite") ?? request.url);
  const locale = url.pathname.split("/")[1];

  if (!locale) {
    return missing();
  }

  headers.set(LOCALE_HEADER, locale);
  // One built root parameter for every company: another would have no prefetched private reads, and
  // going from its page to the rest of the site would draw the whole document again.
  url.pathname = `/${SITE_SEGMENT}${url.pathname}`;
  return NextResponse.rewrite(url, { request: { headers } });
}

export const config = { matcher: ["/((?!_next/|_vercel/|sounds/).*)"] };
