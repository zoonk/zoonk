import "server-only";
import { prisma, related } from "@zoonk/db";

/**
 * Whose request it is as something is saved for it, not when its run began: a guest who makes an
 * account meanwhile takes it along, and the guest is gone. Null once it's deleted.
 */
export async function readRequestOwner(
  requestId: string,
): Promise<{ isGuest: boolean; userId: string } | null> {
  const request = await prisma.orm.public.OnboardingDraft.where({ id: requestId })
    .select("userId")
    .include("user", (user) => user.select("isAnonymous"))
    .first();

  return request && { isGuest: related(request.user).isAnonymous, userId: request.userId };
}
