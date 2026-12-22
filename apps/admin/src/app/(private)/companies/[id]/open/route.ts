import { requireAdminRouteAccess } from "@/lib/admin-guard";
import { getStaffPageLink } from "@zoonk/core/brands/pages/manage";
import { NextResponse } from "next/server";

/**
 * Goes through Admin, so a link staff copy from here opens nothing for anyone else, and looking at a
 * page never counts as the company opening it.
 */
export async function GET(_request: Request, { params }: RouteContext<"/companies/[id]/open">) {
  await requireAdminRouteAccess();
  const { id } = await params;
  const link = await getStaffPageLink(id);

  return link
    ? NextResponse.redirect(link, { headers: { "cache-control": "no-store" } })
    : new Response(null, { status: 404 });
}
