import "server-only";
import { randomUUID } from "node:crypto";
import { type TransactionClient, prisma } from "@zoonk/db";
import { MS_PER_DAY } from "@zoonk/utils/date";

/** Something a person may get wrong only so often in 24 hours, whoever they say they are. */
type Limited = { key: string; limit: number };

function countTries(tx: Pick<TransactionClient, "verification">, key: string): Promise<number> {
  return tx.verification.count({ where: { expiresAt: { gt: new Date() }, identifier: key } });
}

export async function hasTriesLeft({ key, limit }: Limited): Promise<boolean> {
  return (await countTries(prisma, key)) < limit;
}

/**
 * Takes one of the day's tries before anything is looked up, so many sent at once are still counted one by
 * one. Null when there's none left. Whoever was right gives theirs back with `returnTry`.
 */
export function takeTry({ key, limit }: Limited): Promise<string | null> {
  return prisma.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT pg_advisory_xact_lock(hashtextextended(${key}, 0))::text`;

    if ((await countTries(tx, key)) >= limit) {
      return null;
    }

    const { id } = await tx.verification.create({
      data: { expiresAt: new Date(Date.now() + MS_PER_DAY), identifier: key, value: randomUUID() },
      select: { id: true },
    });

    return id;
  });
}

export async function returnTry(id: string): Promise<void> {
  await prisma.verification.deleteMany({ where: { id } });
}
