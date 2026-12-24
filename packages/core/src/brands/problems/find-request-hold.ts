import "server-only";
import { prisma } from "@zoonk/db";

/** Internal workflow bridge: who pays for a request's work, as decided when it was admitted. */
export async function findRequestHold(requestId: string): Promise<string | null> {
  const draft = await prisma.orm.public.OnboardingDraft.where({ id: requestId })
    .select("brandHoldId")
    .first();

  return draft?.brandHoldId ?? null;
}
