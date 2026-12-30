import { getPageProgress } from "@/lib/page-progress";
import { getTeamSite } from "@/lib/site";
import { getRequestSite } from "@zoonk/core/brands/sites/get-site";

const NO_STORE = { headers: { "cache-control": "no-store" } };

/**
 * For a browser that waits for a page: whether there's more than it shows.
 */
export async function GET(
  _request: Request,
  { params }: RouteContext<"/[host]/[lang]/page-progress">,
) {
  const [live, { lang: language }] = await Promise.all([getRequestSite(), params]);
  const site = live ?? (await getTeamSite());

  return site
    ? new Response(await getPageProgress({ language, site }), NO_STORE)
    : new Response(null, { status: 404 });
}
