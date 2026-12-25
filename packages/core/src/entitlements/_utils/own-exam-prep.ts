import "server-only";
import { type Allowance } from "../contract";
import { getExamPrepAccess } from "../limits";
import { readEntitlementViewer } from "./entitlement-viewer";

/** For the screens that start a mock or an exam call, which a company's site never pays for. */
export async function readOwnExamPrep(): Promise<Allowance["examPrep"] | null> {
  const viewer = await readEntitlementViewer();
  return viewer && getExamPrepAccess(viewer.ownTier);
}
