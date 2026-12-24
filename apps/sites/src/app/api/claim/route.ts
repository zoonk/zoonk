import { finishClaim } from "@/lib/finish-claim";
import { appPostRoute, readJsonBody } from "@zoonk/learner-web/lib/http/app-post-route";

/**
 * A route, not a Server Action: the page is theirs from here, so an action's answer would hold all of
 * it drawn again, which Safari and Firefox cut off as the browser leaves for the dashboard and show
 * as an error.
 */
export const POST = appPostRoute("claim", async (request) =>
  finishClaim(await readJsonBody(request)),
);
