import { registerFollowUpStarter } from "@zoonk/core/follow-ups/follow-up-starter";
import { registerMapRunReader } from "@zoonk/core/mind-maps/map-run";

/** `register()` runs this before every server's first request, the proxy's too, so the workflow loads with the first follow-up. */
export function registerFollowUpRuns(): void {
  registerMapRunReader(async (map) => {
    const { findActiveMapRun } = await import("../mind-maps/read-map-run");
    return findActiveMapRun(map);
  });

  registerFollowUpStarter(async (userId) => {
    const [{ startOnce }, { followUpsWorkflow, getFollowUpsToken }] = await Promise.all([
      import("../_shared/run-token"),
      import("./follow-ups-workflow"),
    ]);

    return startOnce(followUpsWorkflow, [{ userId }], getFollowUpsToken(userId));
  });
}
