import "server-only";
import { db, eq, foundRow, tables } from "@zoonk/db";

/** How long a proof that it's them lasts, on the session it was given to. */
const SECOND_STEP_MS = 12 * 60 * 60 * 1000;

function getIdentifier(sessionId: string): string {
  return `school-second-step:${sessionId}`;
}

/** Logging in is a proof too, so whoever just did isn't asked for another code minutes later. */
export async function hasSecondStep(sessionId: string): Promise<boolean> {
  const now = Date.now();

  const [login, step] = await Promise.all([
    db.query.sessions.findFirst({
      columns: { id: true },
      where: { createdAt: { gt: new Date(now - SECOND_STEP_MS) }, id: sessionId },
    }),
    db.query.verifications.findFirst({
      columns: { id: true },
      where: { expiresAt: { gt: new Date(now) }, identifier: getIdentifier(sessionId) },
    }),
  ]);

  return login !== undefined || step !== undefined;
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
