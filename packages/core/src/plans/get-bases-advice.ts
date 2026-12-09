import "server-only";
import { isPlanReady } from "./_utils/apply-plan-change";
import { loadOwnedPlanContext } from "./_utils/owned-plan";
import { type PathBasesAdvice } from "./plan-bases-advice-contract";

export async function getPathBasesAdvice(
  goalId: string,
): Promise<{ advice: PathBasesAdvice; status: "ready" } | { status: "notFound" | "unauthorized" }> {
  "use cache: private";

  const owned = await loadOwnedPlanContext(goalId);

  if (owned.status !== "ready") {
    return owned;
  }

  const ready = owned.context.phases.length > 0 && isPlanReady(owned.context);

  return { advice: { ready, recommended: ready ? "essential" : null }, status: "ready" };
}
