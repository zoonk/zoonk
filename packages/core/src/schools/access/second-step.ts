import "server-only";
import { prisma } from "@zoonk/db";

const SECOND_STEP_MS = 12 * 60 * 60 * 1000;

function getIdentifier(sessionId: string): string {
  return `school-second-step:${sessionId}`;
}

export async function hasSecondStep(sessionId: string): Promise<boolean> {
  const step = await prisma.verification.findFirst({
    select: { id: true },
    where: { expiresAt: { gt: new Date() }, identifier: getIdentifier(sessionId) },
  });

  return step !== null;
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

  await prisma.$transaction([
    prisma.verification.deleteMany({ where: { identifier } }),
    prisma.verification.create({
      data: { expiresAt: new Date(Date.now() + SECOND_STEP_MS), identifier, value: userId },
    }),
  ]);
}
