import "server-only";
import { type TransactionClient } from "@zoonk/db";
import { countOnceToday } from "../../brands/_utils/daily-count";
import { claimCompanyDay } from "../../entitlements/_utils/company-day";

/** What everybody who tries it before an account may cost us in a day, apart from zoonk.com's visitors. */
const DAY_MICROS = 10_000_000;

/** The most each one takes. A chat never passes fourteen lines and one review, about $0.05. */
export const VISIT_MICROS = { chat: 50_000, sentence: 1000 } as const;

/** Enough to go back into the moment a few times. The rest of the day is for whoever comes after. */
const MOST_CHATS = 5;

/** Takes it before the work. False once the day is used up, and then nothing with AI starts. */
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
  await transaction.$queryRaw`SELECT 1 FROM users WHERE id = ${userId}::uuid FOR NO KEY UPDATE`;

  return (
    (await countOnceToday(transaction, { key: `teams-visits:${userId}`, limit: MOST_CHATS })) &&
    (await claimVisit(transaction, { now, organizationId, what: "chat" }))
  );
}
