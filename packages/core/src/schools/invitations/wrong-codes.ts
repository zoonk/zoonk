import "server-only";
import { prisma } from "@zoonk/db";
import { countOnceToday } from "../../brands/_utils/daily-count";

/** Six typed letters can be guessed, so an account gets only so many wrong ones a day. */
const WRONG_CODES_A_DAY = 10;

function getKey(userId: string): string {
  return `school-invitation-tries:${userId}`;
}

export async function hasTriesLeft(userId: string): Promise<boolean> {
  const wrong = await prisma.verification.count({
    where: { expiresAt: { gt: new Date() }, identifier: getKey(userId) },
  });

  return wrong < WRONG_CODES_A_DAY;
}

export function countWrongCode(userId: string): Promise<boolean> {
  const key = getKey(userId);

  return prisma.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT pg_advisory_xact_lock(hashtextextended(${key}, 0))::text`;
    return countOnceToday(tx, { key, limit: WRONG_CODES_A_DAY });
  });
}
