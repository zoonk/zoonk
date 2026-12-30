import { registerFollowUpStarter } from "@zoonk/core/follow-ups/follow-up-starter";
import { registerOutlineRunReader } from "@zoonk/core/lookahead/outline-run";
import { registerMapRunReader } from "@zoonk/core/mind-maps/map-run";

/** `register()` runs this before every server's first request, the proxy's too, so the workflow loads with the first follow-up. */
export function registerFollowUpRuns(): void {
  registerOutlineRunReader(async (input) => {
    const { isOutlining } = await import("../courses/read-outline-run");
    return isOutlining(input);
  });

  registerMapRunReader(async (map) => {
    const { findActiveMapRun } = await import("../mind-maps/read-map-run");
    return findActiveMapRun(map);
  });

  registerFollowUpStarter(async (work) => {
    if ("pageRemovalId" in work) {
      const { startPageRemoval } = await import("../people/page-removal-workflow");
      return startPageRemoval(work.pageRemovalId);
    }

    const [{ startOnce }, { followUpsWorkflow, getFollowUpsToken }] = await Promise.all([
      import("../_shared/run-token"),
      import("./follow-ups-workflow"),
    ]);

    return startOnce(followUpsWorkflow, [work], getFollowUpsToken(work.userId));
  });
}
