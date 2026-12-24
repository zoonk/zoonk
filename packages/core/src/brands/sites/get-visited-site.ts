import "server-only";
import { getMemberSession } from "../../users/get-session";
import { type LiveSite, getRequestSite, getRequestTeamSite } from "./get-site";

/**
 * The company's site as whoever asks may open it: its own team also opens one that isn't live yet.
 * Only pages read this, for the person in front of them. What answers everyone alike, such as the
 * sitemap or a shared link's card, reads `getRequestSite`.
 */
export async function getVisitedSite(): Promise<LiveSite | null> {
  "use cache: private";

  const site = await getRequestSite();

  if (site) {
    return site;
  }

  return (await getMemberSession()) ? getRequestTeamSite() : null;
}
