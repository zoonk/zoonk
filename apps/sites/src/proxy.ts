import { routing } from "@zoonk/learner-web/i18n/routing";
import createMiddleware from "next-intl/middleware";
import { type NextRequest, NextResponse } from "next/server";

const localize = createMiddleware({ ...routing, alternateLinks: false, localeCookie: false });

/** Next.js serves every host from one address, so only the header says whose site was asked for. */
function getSiteHost(request: NextRequest): string {
  const host = request.headers.get("host") ?? request.nextUrl.host;
  return host.replace(/:\d+$/u, "").toLowerCase();
}

/** Puts the site's host before the language, for `[host]/[lang]`. Only the page looks the company up. */
export default function proxy(request: NextRequest) {
  const localized = localize(request);

  if (localized.headers.has("location")) {
    return localized;
  }

  const url = new URL(localized.headers.get("x-middleware-rewrite") ?? request.url);
  url.pathname = `/${encodeURIComponent(getSiteHost(request))}${url.pathname}`;

  const headers = new Headers(localized.headers);
  headers.delete("x-middleware-next");

  return NextResponse.rewrite(url, { headers });
}

/**
 * Paths with a dot go through too, unlike Main's: `/other.zoonk.app/en` would otherwise be read as
 * another company's page on this one's host. Folders in `public` are named here instead.
 */
export const config = { matcher: ["/((?!api/|_next/|_vercel/|sounds/).*)"] };
