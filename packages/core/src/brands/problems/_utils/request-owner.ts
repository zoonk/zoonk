import "server-only";
import { db } from "@zoonk/db";

/**
 * Whose request it is as something is saved for it, not when its run began: a guest who makes an
 * account meanwhile takes it along, and the guest is gone. Null once it's deleted.
 */
export async function readRequestOwner(
  requestId: string,
): Promise<{ isGuest: boolean; userId: string } | null> {
  const request = await db.query.onboardingDrafts.findFirst({
    columns: { userId: true },
    where: { id: requestId },
    with: { user: { columns: { isAnonymous: true } } },
  });

  return request ? { isGuest: request.user.isAnonymous, userId: request.userId } : null;
}
