import "server-only";
import { isUuid } from "@zoonk/utils/uuid";
import { loadOwnedPlanContext } from "../_utils/owned-plan";
import { type PathChangeView } from "../plan-path-view-contract";
import { loadPathEditResult } from "./edit-path";

export async function readPathEditResult({
  goalId,
  changeId,
}: {
  goalId: string;
  changeId: string;
}): Promise<{ change: PathChangeView; status: "ready" } | { status: "notFound" | "unauthorized" }> {
  "use cache: private";

  const owned = await loadOwnedPlanContext(goalId);

  if (owned.status !== "ready") {
    return owned;
  }

  const change = isUuid(changeId)
    ? await loadPathEditResult({ changeId, context: owned.context })
    : null;

  return change ? { change, status: "ready" } : { status: "notFound" };
}
