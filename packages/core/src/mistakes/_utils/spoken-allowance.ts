import "server-only";
import { canStartUsage } from "../../entitlements/_utils/check-usage";
import { getEntitlementViewerFor } from "../../entitlements/_utils/entitlement-viewer";

/** Whether the learner can still have a spoken answer graded, read from their own row, so a sweep with no session can ask too. */
export async function hasSpokenAllowance(userId: string): Promise<boolean> {
  const viewer = await getEntitlementViewerFor(userId);

  return viewer ? canStartUsage({ kind: "assist", now: new Date(), viewer }) : false;
}
