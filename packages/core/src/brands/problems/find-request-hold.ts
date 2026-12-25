import "server-only";
import { db } from "@zoonk/db";

/** Internal workflow bridge: who pays for a request's work, as decided when it was admitted. */
export async function findRequestHold(requestId: string): Promise<string | null> {
  const draft = await db.query.onboardingDrafts.findFirst({
    columns: { brandHoldId: true },
    where: { id: requestId },
  });

  return draft?.brandHoldId ?? null;
}
