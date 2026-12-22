import "server-only";
import { prisma } from "@zoonk/db";

/** Internal workflow bridge: who pays for a request's work, as decided when it was admitted. */
export async function findRequestHold(requestId: string): Promise<string | null> {
  const draft = await prisma.onboardingDraft.findUnique({
    select: { brandHoldId: true },
    where: { id: requestId },
  });

  return draft?.brandHoldId ?? null;
}
