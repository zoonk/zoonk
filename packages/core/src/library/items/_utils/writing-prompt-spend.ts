import "server-only";
import { db, eq, foundRow, tables } from "@zoonk/db";
import {
  claimGuestSpend,
  findGuestHome,
  fitsGuestSpend,
  readGuestSpentMicros,
} from "../../../entitlements/_utils/guest-spend-budget";
import { type WritingSupplyInput, loadWritingSupply } from "../writing-prompt-pool";

const PROMPT_COST_MICROS = 10_000;

export async function canFundWritingPrompts(userId: string, count: number): Promise<boolean> {
  const user = await db.query.users.findFirst({
    columns: { isAnonymous: true },
    where: { id: userId },
  });

  return Boolean(
    user &&
    (!user.isAnonymous ||
      fitsGuestSpend({
        costMicros: count * PROMPT_COST_MICROS,
        spentMicros: await readGuestSpentMicros(new Date(), await findGuestHome(db, userId)),
      })),
  );
}

function reserveWritingPromptSpend({
  count,
  runId,
  userId,
}: {
  count: number;
  runId: string;
  userId: string;
}): Promise<number | null> {
  return db.transaction(async (transaction) => {
    const user = await transaction.query.users.findFirst({
      columns: { isAnonymous: true },
      where: { id: userId },
    });

    if (!user) {
      return null;
    }

    if (!user.isAnonymous) {
      return count;
    }

    const claimed = await transaction
      .insert(tables.writingPromptSpends)
      .values({ count, runId })
      .onConflictDoNothing();

    if (!claimed.rowCount) {
      const prior = foundRow(
        await transaction.query.writingPromptSpends.findFirst({ where: { runId } }),
      );

      return prior.count;
    }

    const allowed = await claimGuestSpend({
      costMicros: count * PROMPT_COST_MICROS,
      now: new Date(),
      organizationId: await findGuestHome(transaction, userId),
      transaction,
    });

    if (!allowed) {
      foundRow(
        await transaction
          .delete(tables.writingPromptSpends)
          .where(eq(tables.writingPromptSpends.runId, runId))
          .returning({ runId: tables.writingPromptSpends.runId }),
      );

      return null;
    }

    return count;
  });
}

export async function admitWritingPromptWork({
  input,
  poolToken,
  runId,
}: {
  input: WritingSupplyInput;
  poolToken: string;
  runId: string;
}) {
  const supply = await loadWritingSupply(input, poolToken);
  const count = supply?.missing ?? 0;

  if (count === 0) {
    return { count, status: "ready" as const };
  }

  const reserved = await reserveWritingPromptSpend({ count, runId, userId: input.userId });

  return reserved === null
    ? { count: 0, status: "signUpRequired" as const }
    : { count: reserved, status: "writing" as const };
}

export async function requireWritingPromptSpend({
  runId,
  slot,
  userId,
}: {
  runId: string;
  slot: number;
  userId: string;
}): Promise<void> {
  const user = await db.query.users.findFirst({
    columns: { isAnonymous: true },
    where: { id: userId },
  });

  if (user && !user.isAnonymous) {
    return;
  }

  const reservation = await db.query.writingPromptSpends.findFirst({ where: { runId } });

  if (!user || !Number.isInteger(slot) || slot < 0 || slot >= (reservation?.count ?? 0)) {
    throw new Error("Writing prompt slot has no spend reservation.");
  }
}
