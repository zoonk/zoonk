import { keepAtEdge } from "@/lib/keep-at-edge";
import { getDrawnLook } from "@zoonk/core/brands/look/get-company-look";
import { getRequestTeamSite } from "@zoonk/core/brands/sites/get-site";
import { LOOKED_PAGE, getLookSheet } from "@zoonk/ui/lib/company-look";

const CSS = "text/css; charset=utf-8";
const DAY_IN_SECONDS = 86_400;

/**
 * What this company's pages wear, for the first paint, which comes before anyone knows whose page it
 * is. A page nobody has claimed wears our own design, as it shows no logo.
 */
export async function GET() {
  const site = await getRequestTeamSite();

  if (!site?.claimed) {
    return new Response("", { headers: { "Cache-Control": "no-store", "Content-Type": CSS } });
  }

  const { organizationId } = site;
  const look = await getDrawnLook(organizationId);

  return new Response(look ? getLookSheet(look, LOOKED_PAGE) : "", {
    headers: {
      ...keepAtEdge({ organizationId, seconds: DAY_IN_SECONDS }),
      "Cache-Control": "public, max-age=0, must-revalidate",
      "Content-Type": CSS,
    },
  });
}
