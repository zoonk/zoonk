import { getDrawnLook } from "@zoonk/core/brands/look/get-company-look";
import { getRequestTeamSite } from "@zoonk/core/brands/sites/get-site";
import { siteTag } from "@zoonk/core/cache/tags";
import { LOOKED_PAGE, getLookSheet } from "@zoonk/ui/lib/company-look";

const CSS = "text/css; charset=utf-8";

/** Kept at the edge until the company's page changes, and asked for again on every visit. */
const KEPT = {
  "Cache-Control": "public, max-age=0, must-revalidate",
  "Vercel-CDN-Cache-Control": "public, max-age=86400",
};

/**
 * What this company's pages wear, for the first paint, which comes before anyone knows whose page it
 * is. A page nobody has claimed wears our own design, as it shows no logo.
 */
export async function GET() {
  const site = await getRequestTeamSite();

  if (!site?.claimed) {
    return new Response("", { headers: { "Cache-Control": "no-store", "Content-Type": CSS } });
  }

  const look = await getDrawnLook(site.organizationId);

  return new Response(look ? getLookSheet(look, LOOKED_PAGE) : "", {
    headers: { ...KEPT, "Content-Type": CSS, "Vercel-Cache-Tag": siteTag(site.organizationId) },
  });
}
