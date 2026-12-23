import "server-only";
import { prisma } from "@zoonk/db";

/**
 * Whose request it is as something is saved for it, not when its run began: a guest who makes an
 * account meanwhile takes it along, and the guest is gone. Null once it's deleted.
 */
export async function readRequestOwner(
  requestId: string,
): Promise<{ isGuest: boolean; userId: string } | null> {
  const request = await prisma.onboardingDraft.findUnique({
    select: { user: { select: { isAnonymous: true } }, userId: true },
    where: { id: requestId },
  });

  return request && { isGuest: request.user.isAnonymous, userId: request.userId };
}
