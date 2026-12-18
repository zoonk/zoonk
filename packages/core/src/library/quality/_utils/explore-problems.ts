import { checkWrittenExplore } from "../../steps/written-screens";
import { type DrawnScreen } from "../drawn-screens";

/**
 * An explore that fails its template's rules is left out of the stored step, while the screen's
 * text still tells the learner to move it, so a first draft's is sent to the fix round.
 */
export function findExploreProblems(screen: DrawnScreen): string[] {
  if (screen.kind !== "explanation" || !screen.explore) {
    return [];
  }

  const checked = checkWrittenExplore(screen.explore);

  return checked.ok
    ? []
    : [
        `Its explore (${screen.explore.template}) breaks its template's rules, so learners would read this text without it: ${checked.issues.join("; ")}. Fix the explore, or say the idea without it.`,
      ];
}
