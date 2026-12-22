import { hostnameOf, siteAddress } from "@zoonk/core/brands/sites/host";
import { SITE_COOKIE, siteHeaders } from "@zoonk/core/brands/sites/request";
import { LOCALE_HEADER, routing } from "@zoonk/learner-web/i18n/routing";
import { getApiDeploymentHeaders } from "@zoonk/utils/api-deployment";
import { API_URL } from "@zoonk/utils/url";
import createMiddleware from "next-intl/middleware";
import { NextRequest, NextResponse } from "next/server";

const localize = createMiddleware({ ...routing, alternateLinks: false, localeCookie: false });
const PERMANENT = 308;
const SAFE_METHODS = new Set(["GET", "HEAD", "OPTIONS"]);

function missing() {
  return new NextResponse(null, { status: 404 });
}

async function proxyApi(request: NextRequest, host: string) {
  const { pathname, search } = request.nextUrl;

  if (/^\/v1\/auth(?:\/|$)/iu.test(pathname) || pathname.includes("%")) {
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

  const authorization = token ? `Bearer ${token}` : request.headers.get("authorization");

  if (authorization) {
    headers.set("authorization", authorization);
  }

  const deployment = await getApiDeploymentHeaders();

  for (const [name, value] of Object.entries({ ...deployment, ...siteHeaders(host) })) {
    headers.set(name, value);
  }

  return NextResponse.rewrite(new URL(pathname + search, API_URL), { request: { headers } });
}

export default function proxy(request: NextRequest) {
  if (request.nextUrl.pathname === "/api/cache/tags") {
    return NextResponse.next();
  }

  const authority = request.headers.get("host") ?? request.nextUrl.host;
  const host = hostnameOf(authority);

  if (host === "zoonk.app" || host === "www.zoonk.app") {
    return NextResponse.redirect("https://brands.zoonk.com", PERMANENT);
  }

  const preview =
    process.env.VERCEL_ENV === "preview" &&
    (host?.endsWith("-zoonk.vercel.app") || host === "sites.zoonk.dev");

  const switched = preview && request.nextUrl.searchParams.get("site");

  const slug = switched || request.cookies.get("preview-site")?.value;
  const previewHost = slug ? `${slug}.zoonk.app` : "";
  const address = siteAddress(preview ? previewHost : authority);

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

  if (pathname.startsWith("/v1/")) {
    return proxyApi(request, address.hostname);
  }

  return routeSite({ authority, hostname: address.hostname, request });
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
  headers.set("x-forwarded-host", authority);
  headers.set("x-forwarded-proto", request.nextUrl.protocol.slice(0, -1));

  for (const [name, value] of Object.entries(siteHeaders(hostname))) {
    headers.set(name, value);
  }

  if (pathname.startsWith("/api/")) {
    return NextResponse.next({ request: { headers } });
  }

  const localized = localize(new NextRequest(request.url, { headers }));

  if (localized.headers.has("location")) {
    return localized;
  }

  const url = new URL(localized.headers.get("x-middleware-rewrite") ?? request.url);
  const locale = url.pathname.split("/")[1];

  if (!locale) {
    return missing();
  }

  headers.set(LOCALE_HEADER, locale);
  // Only a built root parameter prefetches the learner's private reads.
  const segment =
    url.pathname === `/${locale}` || url.pathname === `/${locale}/` ? hostname : "site";

  url.pathname = `/${segment}${url.pathname}`;
  return NextResponse.rewrite(url, { request: { headers } });
}

export const config = { matcher: ["/((?!_next/|_vercel/|sounds/).*)"] };
