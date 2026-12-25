import "server-only";
import { sql, type TransactionClient } from "@zoonk/db";
import { countOnceToday } from "../../brands/_utils/daily-count";
import { claimCompanyDay } from "../../entitlements/_utils/company-day";

/** For everybody who tries it before an account, apart from zoonk.com's visitors. */
const DAY_MICROS = 10_000_000;

/** A chat never passes fourteen lines and one review, about $0.05. */
export const VISIT_MICROS = { chat: 50_000, sentence: 1000 } as const;

const MOST_CHATS = 5;

/** Taken before the work. False once the day is used up, and then nothing with AI starts. */
export function claimVisit(
  transaction: TransactionClient,
  {
    now,
    organizationId,
    what,
  }: { now: Date; organizationId: string; what: keyof typeof VISIT_MICROS },
): Promise<boolean> {
  return claimCompanyDay({
    budgetMicros: DAY_MICROS,
    costMicros: VISIT_MICROS[what],
    now,
    organizationId,
    transaction,
  });
}

export async function claimVisitorChat(
  transaction: TransactionClient,
  { now, organizationId, userId }: { now: Date; organizationId: string; userId: string },
): Promise<boolean> {
  // One at a time for each visitor, so two presses can't both be their last.
  await transaction.execute(sql`SELECT 1 FROM users WHERE id = ${userId}::uuid FOR NO KEY UPDATE`);

  return (
    (await countOnceToday(transaction, { key: `teams-visits:${userId}`, limit: MOST_CHATS })) &&
    (await claimVisit(transaction, { now, organizationId, what: "chat" }))
  );
}
