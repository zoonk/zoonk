import { isUuid } from "@zoonk/utils/uuid";
import { loadOwnedPlanContext } from "../_utils/owned-plan";
import { loadPathEditResult } from "../path/edit-path";
import { type PathChangeView } from "../plan-path-view-contract";

export async function readPathEditResult({
  goalId,
  changeId,
}: {
  goalId: string;
  changeId: string;
}): Promise<{ change: PathChangeView; status: "ready" } | { status: "notFound" | "unauthorized" }> {
  const owned = await loadOwnedPlanContext(goalId);

  if (owned.status !== "ready") {
    return owned;
  }

  const change = isUuid(changeId)
    ? await loadPathEditResult({ changeId, context: owned.context })
    : null;

  return change ? { change, status: "ready" } : { status: "notFound" };
}
