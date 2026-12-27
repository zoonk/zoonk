import "server-only";
import { type Goal } from "@zoonk/db";
import { readEntitlementViewer } from "../../../entitlements/_utils/entitlement-viewer";
import { getExamPrepAccess } from "../../../entitlements/limits";

export type AnytimeMockAccess = "open" | "plusRequired";

export async function getAnytimeMockAccess(goal: Pick<Goal, "kind">): Promise<AnytimeMockAccess> {
  const viewer = await readEntitlementViewer();

  return goal.kind === "exam" && viewer && !getExamPrepAccess(viewer.ownTier).includesMockExams
    ? "plusRequired"
    : "open";
}
