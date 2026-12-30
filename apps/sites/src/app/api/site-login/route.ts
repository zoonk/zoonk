import { getSafeAppRelativePath } from "@zoonk/core/auth/ott-redirect";
import { getSignInSite } from "@zoonk/core/brands/sites/get-site";
import { getRouterPayloadFallback } from "@zoonk/core/navigation/document-route";
import { getSiteUserId, needsSiteConsent } from "@zoonk/core/users/get-session";
import { MAIN_URL } from "@zoonk/utils/url";
import { type NextRequest, NextResponse } from "next/server";

export async function GET(request: NextRequest) {
  const routerFallback = getRouterPayloadFallback(request);

  if (routerFallback) {
    return routerFallback;
  }

  const [site, userId, needsConsent] = await Promise.all([
    getSignInSite(),
    getSiteUserId(),
    needsSiteConsent(),
  ]);

  if (!site) {
    return new Response(null, { status: 404 });
  }

  const next = getSafeAppRelativePath(request.nextUrl.searchParams.get("next")) ?? "/today";
  // Next names its own server here in development, not the address the person is on.
  const authority = request.headers.get("host") ?? request.nextUrl.host;
  const origin = `${request.nextUrl.protocol}//${authority}`;

  if (userId && !needsConsent) {
    return NextResponse.redirect(new URL(next, origin));
  }

  // A company's own domain gets its login, and the yes, through zoonk.com in one go.
  if (site.custom) {
    return NextResponse.redirect(new URL(`/login?next=${encodeURIComponent(next)}`, origin));
  }

  const destination = new URL("/api/site-login", MAIN_URL);

  destination.search = new URLSearchParams({
    host: site.hostname,
    next,
    origin,
    ...(userId && { user: userId }),
  }).toString();

  return NextResponse.redirect(destination);
}
