import { type TransactionClient } from "@zoonk/db";
import {
  type EntitlementViewer,
  getEntitlementViewerFor,
} from "../../entitlements/_utils/entitlement-viewer";
import { type ClaimSubject } from "../../entitlements/_utils/find-sponsor";

/** A close can take seconds: tier authorization is read again inside the reservation fence. */
export async function refreshLiveCallViewer({
  isGuest,
  subject,
  transaction,
  userId,
}: {
  isGuest: boolean;
  /** What the call is for, once it's known. */
  subject?: ClaimSubject;
  transaction: TransactionClient;
  userId: string;
}): Promise<EntitlementViewer | null> {
  const viewer = await getEntitlementViewerFor(userId, transaction, subject);
  return viewer && isGuest ? { isGuest: true, tier: "guest", userId } : viewer;
}
