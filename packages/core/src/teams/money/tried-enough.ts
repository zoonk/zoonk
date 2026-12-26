import "server-only";
import { type TransactionClient, matching, tables } from "@zoonk/db";
import { type HoldWork, toWorkKey } from "../../brands/billing/_utils/bill-amounts";
import { getUsagePeriodStarts } from "../../entitlements/_utils/usage-periods";
import { MAX_LESSON_DRAFTS } from "../../library/generation/held-back-drafts";

/** As many as the library gives a lesson before it waits for our team. */
const FREE_TRIES = MAX_LESSON_DRAFTS;

/**
 * Whether the same thing failed so often today that the next press waits for tomorrow. What fails is ours to pay, so
 * without this somebody could press all day on our money. A try that never got an answer from an AI cost nothing, so
 * it isn't one of them. `about` is what a hold's id starts with.
 */
export async function wasTriedEnough(
  tx: TransactionClient,
  {
    about,
    now,
    organizationId,
    work,
  }: { about: string; now: Date; organizationId: string; work: HoldWork },
): Promise<boolean> {
  const failed = await tx.$count(
    tables.brandHolds,
    matching.brandHolds({
      onceMade: true,
      organizationId,
      settledAt: { gte: getUsagePeriodStarts(now).day },
      settledMicros: { isNotNull: true },
      workKey: { like: `${toWorkKey(work, about)}:%` },
    }),
  );

  return failed >= FREE_TRIES;
}

/** Those of them somebody can ask for now. */
export async function dropTired(
  tx: TransactionClient,
  { lessonIds, ...asked }: { lessonIds: readonly string[]; now: Date; organizationId: string },
): Promise<string[]> {
  const tired = await Promise.all(
    lessonIds.map((about) => wasTriedEnough(tx, { ...asked, about, work: "lesson" })),
  );

  return lessonIds.filter((_, index) => !tired[index]);
}
