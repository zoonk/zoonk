import { FIRST_OPEN_COOKIE } from "@/lib/first-open/first-open-cookie";
import { PRIVATE_PAGE_COOKIE, type PrivatePageHint } from "@/lib/private-page-hint";
import {
  STAFF_VIEW_PARAM,
  findPreviewedPage,
  findPrivatePage,
} from "@zoonk/core/brands/pages/preview";
import { siteAddress } from "@zoonk/core/brands/sites/host";
import { PREVIEW_COOKIE, requestSiteHost } from "@zoonk/core/brands/sites/request";
import { type NextRequest, NextResponse } from "next/server";

const FIRST_OPEN_SECONDS = 600;

function goTo(location: string) {
  return new NextResponse(null, {
    headers: {
      "cache-control": "no-store",
      location,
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
  const isStaff = request.nextUrl.searchParams.has(STAFF_VIEW_PARAM);
  const address = siteAddress(requestSiteHost(request.headers) ?? "");

  if (!address?.slug) {
    return new Response(null, { status: 404 });
  }

  const previewed = await findPreviewedPage({ previewKey, slug: address.slug });

  if (!previewed) {
    const page = await findPrivatePage(previewKey);

    if (!page) {
      return new Response(null, { status: 404 });
    }

    const url = new URL(page);

    if (isStaff) {
      url.searchParams.set(STAFF_VIEW_PARAM, "");
    }

    return goTo(url.toString());
  }

  const response = goTo("/");

  const cookie = {
    httpOnly: true,
    path: "/",
    sameSite: "lax",
    secure: request.nextUrl.protocol === "https:",
  } as const;

  response.cookies.set(PREVIEW_COOKIE, previewKey, cookie);

  const hint: PrivatePageHint = previewed.state === "ready" ? "made" : "setup";
  response.cookies.set(PRIVATE_PAGE_COOKIE, hint, { ...cookie, httpOnly: false });

  if (!isStaff) {
    response.cookies.set(FIRST_OPEN_COOKIE, "1", { ...cookie, maxAge: FIRST_OPEN_SECONDS });
  }

  return response;
}
