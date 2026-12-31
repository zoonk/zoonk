import { APP_LINK_COMPONENTS } from "@/lib/app-links";
import { APPLE_APP_IDS } from "@zoonk/utils/apple-apps";

export function GET() {
  return Response.json({
    applinks: { details: [{ appIDs: APPLE_APP_IDS, components: APP_LINK_COMPONENTS }] },
  });
}
