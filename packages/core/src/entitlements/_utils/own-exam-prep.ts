import "server-only";
import { type Allowance } from "../contract";
import { getExamPrepAccess } from "../limits";
import { readEntitlementViewer } from "./entitlement-viewer";

/**
 * For the screens that start a mock or an exam call: a company's page never pays for one, and a company somebody works
 * for does for what it covers. Without a goal, it's for the one they're on.
 */
export async function readOwnExamPrep(goalId?: string): Promise<Allowance["examPrep"] | null> {
  const viewer = await readEntitlementViewer(goalId);
  return viewer && getExamPrepAccess(viewer.ownTier);
}
