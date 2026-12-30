import "server-only";
import { type LiveSite } from "@zoonk/core/brands/sites/get-site";
import { isPrivateSite } from "@zoonk/core/brands/sites/private-site";
import { getActiveGoalId } from "@zoonk/core/goals/get-active-goal-id";
import { headers } from "next/headers";
import { PATH_HEADER } from "./path-header";

const HOME = /^\/(?:[a-z]{2}\/?)?(?:\?|$)/u;

/**
 * Someone with a plan here who opens the site's address came to go on with it. From one of its
 * pages, they asked for the courses. A team looking over its academy before it goes live came for that.
 */
export async function opensPlan(site: LiveSite): Promise<boolean> {
  const request = await headers();
  const isOpening = request.get("sec-fetch-dest") === "document";

  if (!isOpening || !HOME.test(request.get(PATH_HEADER) ?? "/") || isPrivateSite(site)) {
    return false;
  }

  return (await getActiveGoalId()) !== null;
}
