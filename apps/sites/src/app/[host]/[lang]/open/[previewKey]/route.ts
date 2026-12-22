import { checkBrandPreview } from "@zoonk/core/brands/pages/preview";
import { siteAddress } from "@zoonk/core/brands/sites/host";
import { PREVIEW_COOKIE, requestSiteHost } from "@zoonk/core/brands/sites/request";
import { type NextRequest, NextResponse } from "next/server";

export async function GET(
  request: NextRequest,
  { params }: RouteContext<"/[host]/[lang]/open/[previewKey]">,
) {
  const { previewKey } = await params;
  const address = siteAddress(requestSiteHost(request.headers) ?? "");

  if (!address?.slug || !(await checkBrandPreview({ previewKey, slug: address.slug }))) {
    return new Response(null, { status: 404 });
  }

  const response = new NextResponse(null, {
    headers: {
      "cache-control": "no-store",
      location: "/",
      "referrer-policy": "no-referrer",
      "x-robots-tag": "noindex",
    },
    status: 303,
  });

  response.cookies.set(PREVIEW_COOKIE, previewKey, {
    httpOnly: true,
    path: "/",
    sameSite: "lax",
    secure: request.nextUrl.protocol === "https:",
  });

  return response;
}
