import "server-only";
import { type TransactionClient, sql, tables } from "@zoonk/db";
import { MS_PER_MINUTE } from "@zoonk/utils/date";

const MOST_WRONG = 5;
const PAUSE_MS = 10 * MS_PER_MINUTE;

type Tried = { code: string; now: Date; userId: string };

function toKey(userId: string): string {
  return `colleague-codes:${userId}`;
}

function readWrong(tx: TransactionClient, { now, userId }: Tried) {
  return tx.query.verifications.findMany({
    columns: { value: true },
    where: { expiresAt: { gt: now }, identifier: toKey(userId) },
  });
}

/** Each person's tries go one at a time from here to the end of the write, so many at once still count. */
export async function isPausedFromCodes(tx: TransactionClient, tried: Tried): Promise<boolean> {
  await tx.execute(sql`SELECT 1 FROM users WHERE id = ${tried.userId}::uuid FOR NO KEY UPDATE`);
  const wrong = await readWrong(tx, tried);
  return wrong.length >= MOST_WRONG;
}

/** The same wrong one again, such as an old link loaded twice, is one try. */
export async function countWrongCode(tx: TransactionClient, tried: Tried): Promise<void> {
  const { code, now, userId } = tried;
  const wrong = await readWrong(tx, tried);

  if (!wrong.some(({ value }) => value === code)) {
    await tx
      .insert(tables.verifications)
      .values({
        expiresAt: new Date(now.getTime() + PAUSE_MS),
        identifier: toKey(userId),
        value: code,
      });
  }
}
