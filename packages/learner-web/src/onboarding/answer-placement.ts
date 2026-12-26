import { type PlacementOutcome } from "@zoonk/learn/onboarding/onboarding-actions";
import { type PlacementTestActions } from "@zoonk/learn/placement-test/placement-test-actions";
import { getLocalTimeZone } from "@zoonk/utils/time-zone";
import { postToApp } from "../lib/http/post-to-app";

/** Not a Server Action: the answer expires the goal's tags, which would render the test again. */
export function getPlacementAnswer(goalId: string): PlacementTestActions["answer"] {
  return async (input) =>
    (await postToApp<PlacementOutcome>({
      body: { ...input, timeZone: getLocalTimeZone() },
      path: `/api/goals/${encodeURIComponent(goalId)}/placement/answers`,
    })) ?? { status: "failed" };
}
