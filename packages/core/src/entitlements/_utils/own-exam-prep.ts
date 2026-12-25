import "server-only";
import { cacheTag } from "next/cache";
import { getUserSubscriptionCacheTag } from "../../cache/tags";
import { type Allowance } from "../contract";
import { getExamPrepAccess } from "../limits";
import { readEntitlementViewer } from "./entitlement-viewer";

/** For the screens that start a mock or an exam call, which a company's site never pays for. */
export async function readOwnExamPrep(): Promise<Allowance["examPrep"] | null> {
  const viewer = await readEntitlementViewer();

  if (!viewer) {
    return null;
  }

  cacheTag(getUserSubscriptionCacheTag(viewer.userId));
  return getExamPrepAccess(viewer.ownTier);
}
