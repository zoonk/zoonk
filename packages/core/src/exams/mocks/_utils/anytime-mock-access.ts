import "server-only";
import { type Goal } from "@zoonk/db";
import { readEntitlementViewer } from "../../../entitlements/_utils/entitlement-viewer";
import { getExamPrepAccess } from "../../../entitlements/limits";

export type AnytimeMockAccess = "open" | "plusRequired";

export async function getAnytimeMockAccess(
  goal: Pick<Goal, "kind"> & Partial<Pick<Goal, "id">>,
): Promise<AnytimeMockAccess> {
  const viewer = await readEntitlementViewer({ goalId: goal.id });

  return goal.kind === "exam" && viewer && !getExamPrepAccess(viewer.tier).includesMockExams
    ? "plusRequired"
    : "open";
}
