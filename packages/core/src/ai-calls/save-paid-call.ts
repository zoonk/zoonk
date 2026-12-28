import "server-only";
import { type TransactionClient, db, foundRow, matching, tables } from "@zoonk/db";
import { safeAsync } from "@zoonk/utils/error";
import { reportFailure } from "@zoonk/utils/logger";
import { readAiPrice } from "../brands/billing/_utils/period";
import { chargeHold } from "../brands/billing/charges";
import { type AiCallRow, withLinkedIds } from "./write-ai-calls";

async function saveCall(
  tx: TransactionClient,
  { holdId, row }: { holdId: string; row: AiCallRow },
): Promise<void> {
  const { organizationId, period } = foundRow(
    await tx.query.brandHolds.findFirst({
      columns: { organizationId: true },
      where: { id: holdId },
      with: { period: { columns: { subscriptionId: true } } },
    }),
  );

  const [linked] = await withLinkedIds([row], tx);

  if (row.failed !== null) {
    await tx.delete(tables.aiCalls).where(matching.aiCalls({ id: row.runId, runId: row.runId }));
  }

  await tx
    .insert(tables.aiCalls)
    .values({ ...row, ...linked, payerOrganizationId: organizationId });

  if (row.failed !== false) {
    return;
  }

  const aiPriceMicros = await readAiPrice(tx, period);

  if (typeof row.costUsd !== "number" || aiPriceMicros === null) {
    reportFailure("A company's AI call has no known cost or price, so nobody was charged", {
      key: row.task,
      tags: { "ai.run": row.runId },
    });

    return;
  }

  await chargeHold(tx, {
    holdId,
    kind: "ai",
    micros: Math.round(row.costUsd * aiPriceMicros),
    occurredAt: new Date(row.createdAt ?? Date.now()),
    sourceKey: row.runId,
  });
}

/**
 * Saves a call a company pays for, with its line on the bill in the same write. The payer comes from
 * the hold alone. A failed save throws, so its caller fails instead of the charge going missing.
 */
export async function savePaidCall(input: { holdId: string; row: AiCallRow }): Promise<void> {
  const { error } = await safeAsync(() => db.transaction((tx) => saveCall(tx, input)));

  if (error) {
    reportFailure("A company's AI call wasn't saved", {
      error,
      key: input.row.task,
      tags: { "ai.run": input.row.runId, "brand.hold": input.holdId },
    });

    throw error;
  }
}
