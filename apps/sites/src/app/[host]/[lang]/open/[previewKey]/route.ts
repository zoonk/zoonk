import { FIRST_OPEN_COOKIE } from "@/lib/first-open/first-open-cookie";
import { STAFF_VIEW_PARAM, checkBrandPreview } from "@zoonk/core/brands/pages/preview";
import { findLiveSite } from "@zoonk/core/brands/sites/get-site";
import { siteAddress } from "@zoonk/core/brands/sites/host";
import { PREVIEW_COOKIE, requestSiteHost } from "@zoonk/core/brands/sites/request";
import { type NextRequest, NextResponse } from "next/server";

const FIRST_OPEN_SECONDS = 600;

function goHome() {
  return new NextResponse(null, {
    headers: {
      "cache-control": "no-store",
      location: "/",
      "referrer-policy": "no-referrer",
      "x-robots-tag": "noindex",
    },
    status: 303,
  });
}

export async function GET(
  request: NextRequest,
  { params }: RouteContext<"/[host]/[lang]/open/[previewKey]">,
) {
  const { previewKey } = await params;
  const address = siteAddress(requestSiteHost(request.headers) ?? "");

  if (!address?.slug) {
    return new Response(null, { status: 404 });
  }

  if (!(await checkBrandPreview({ previewKey, slug: address.slug }))) {
    const site = await findLiveSite(address.hostname);
    return site?.claimed ? goHome() : new Response(null, { status: 404 });
  }

  const response = goHome();

  const cookie = {
    httpOnly: true,
    path: "/",
    sameSite: "lax",
    secure: request.nextUrl.protocol === "https:",
  } as const;

  response.cookies.set(PREVIEW_COOKIE, previewKey, cookie);

  if (!request.nextUrl.searchParams.has(STAFF_VIEW_PARAM)) {
    response.cookies.set(FIRST_OPEN_COOKIE, "1", { ...cookie, maxAge: FIRST_OPEN_SECONDS });
  }

  return response;
}
