import { getTeamSite } from "@/lib/site";
import { getRequestSite } from "@zoonk/core/brands/sites/get-site";

const NO_STORE = { headers: { "cache-control": "no-store" } };

export async function GET() {
  const site = (await getRequestSite()) ?? (await getTeamSite());

  return site ? new Response(site.state, NO_STORE) : new Response(null, { status: 404 });
}
