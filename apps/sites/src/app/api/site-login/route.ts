import { getSafeAppRelativePath } from "@zoonk/core/auth/ott-redirect";
import { getSignInSite } from "@zoonk/core/brands/sites/get-site";
import { MAIN_URL } from "@zoonk/utils/url";
import { type NextRequest, NextResponse } from "next/server";

export async function GET(request: NextRequest) {
  const site = await getSignInSite();

  if (!site || site.custom) {
    return new Response(null, { status: 404 });
  }

  const next = getSafeAppRelativePath(request.nextUrl.searchParams.get("next")) ?? "/today";
  const destination = new URL("/api/site-login", MAIN_URL);
  // Next names its own server here in development, not the address the person is on.
  const authority = request.headers.get("host") ?? request.nextUrl.host;

  destination.search = new URLSearchParams({
    host: site.hostname,
    next,
    origin: `${request.nextUrl.protocol}//${authority}`,
  }).toString();

  return NextResponse.redirect(destination);
}
