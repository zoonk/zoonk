import { getPageProgress } from "@/lib/page-progress";
import { getRequestSite } from "@zoonk/core/brands/sites/get-site";

/** For a browser that waits for a page or its piece: whether there's more than it shows. */
export async function GET() {
  const site = await getRequestSite();

  return site
    ? new Response(await getPageProgress(site), { headers: { "cache-control": "no-store" } })
    : new Response(null, { status: 404 });
}
