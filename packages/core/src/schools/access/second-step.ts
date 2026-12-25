import "server-only";
import { db, eq, foundRow, tables } from "@zoonk/db";

const SECOND_STEP_MS = 12 * 60 * 60 * 1000;

function getIdentifier(sessionId: string): string {
  return `school-second-step:${sessionId}`;
}

export async function hasSecondStep(sessionId: string): Promise<boolean> {
  const step = await db.query.verifications.findFirst({
    columns: { id: true },
    where: { expiresAt: { gt: new Date() }, identifier: getIdentifier(sessionId) },
  });

  return step !== undefined;
}

/** After a passkey or a code by email was checked for this very session. */
export async function recordSecondStep({
  sessionId,
  userId,
}: {
  sessionId: string;
  userId: string;
}): Promise<void> {
  const identifier = getIdentifier(sessionId);

  await db.transaction(async (tx) => {
    await tx.delete(tables.verifications).where(eq(tables.verifications.identifier, identifier));

    await tx
      .insert(tables.verifications)
      .values({ expiresAt: new Date(Date.now() + SECOND_STEP_MS), identifier, value: userId })
      .returning()
      .then(foundRow);
  });
}
