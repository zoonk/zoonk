import "server-only";
import { type AiGeneration } from "@zoonk/ai/provenance/ai-generation-sink";
import { type TransactionClient, db, foundRow, matching, tables } from "@zoonk/db";
import { safeAsync } from "@zoonk/utils/error";
import { reportFailure } from "@zoonk/utils/logger";
import { readAiPrice } from "../brands/billing/_utils/ai-price";
import { MICROS_PER_DOLLAR } from "../brands/billing/_utils/bill-amounts";
import { chargeHold } from "../brands/billing/charges";
import { type AiCallRow, toAiCallRow, withLinkedIds } from "./write-ai-calls";

/** Null when the call's cost can't be known, which bills nothing and needs someone to look. */
function toBilledMicros(row: AiCallRow): number | null {
  const price = readAiPrice();

  return typeof row.costUsd === "number" && price !== null
    ? Math.floor(row.costUsd * price * MICROS_PER_DOLLAR)
    : null;
}

async function saveCall(
  tx: TransactionClient,
  { holdId, row }: { holdId?: string; row: AiCallRow },
): Promise<void> {
  const hold = holdId && foundRow(await tx.query.brandHolds.findFirst({ where: { id: holdId } }));
  const [linked] = await withLinkedIds([row], tx);

  if (row.failed !== null) {
    await tx.delete(tables.aiCalls).where(matching.aiCalls({ id: row.runId, runId: row.runId }));
  }

  await tx
    .insert(tables.aiCalls)
    .values({ ...row, ...linked, ...(hold && { payerOrganizationId: hold.organizationId }) });

  if (!holdId || row.failed !== false) {
    return;
  }

  const micros = toBilledMicros(row);

  if (micros === null) {
    reportFailure("A company's AI call has no known cost, so nobody was charged", {
      key: row.task,
      tags: { "ai.run": row.runId },
    });

    return;
  }

  await chargeHold(tx, {
    holdId,
    kind: "ai",
    micros,
    occurredAt: new Date(row.createdAt ?? Date.now()),
    sourceKey: row.runId,
  });
}

/**
 * Saves a call in the write that settles its work, so neither stays without the other, with its line
 * on the bill when a company pays for it. Call it after any learner lock.
 */
export function saveCallInWrite(tx: TransactionClient, generation: AiGeneration): Promise<void> {
  return saveCall(tx, { holdId: generation.context?.holdId, row: toAiCallRow(generation) });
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
