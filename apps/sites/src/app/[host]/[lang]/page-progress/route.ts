import { getTeamSite } from "@/lib/site";
import { getRequestSite } from "@zoonk/core/brands/sites/get-site";

const NO_STORE = { headers: { "cache-control": "no-store" } };

/** For a browser that waits for a company's website to be read: how far its page is. */
export async function GET() {
  const site = (await getRequestSite()) ?? (await getTeamSite());

  return site ? new Response(site.state, NO_STORE) : new Response(null, { status: 404 });
}
