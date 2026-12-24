import { getPageProgress } from "@/lib/page-progress";
import { getRequestSite } from "@zoonk/core/brands/sites/get-site";

/** For a browser that waits for a page or its courses: whether there's more than it shows. */
export async function GET(
  _request: Request,
  { params }: RouteContext<"/[host]/[lang]/page-progress">,
) {
  const [site, { lang: language }] = await Promise.all([getRequestSite(), params]);

  return site
    ? new Response(await getPageProgress({ language, site }), {
        headers: { "cache-control": "no-store" },
      })
    : new Response(null, { status: 404 });
}
