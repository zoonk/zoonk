import "server-only";
import { type AiGeneration } from "@zoonk/ai/provenance/ai-generation-sink";
import { type TransactionClient, db, isForeignKeyError, matching, tables } from "@zoonk/db";
import { isUuid } from "@zoonk/utils/uuid";

export type AiCallRow = typeof tables.aiCalls.$inferInsert;

function toCount(value: number | undefined): number {
  return value === undefined ? 0 : Math.round(value);
}

export function toAiCallRow({
  context = {},
  failed,
  pending,
  provenance,
  task,
}: AiGeneration): AiCallRow {
  const { usage } = provenance;

  return {
    audioSeconds: usage.audioSeconds ?? null,
    cacheReadTokens: toCount(usage.cacheReadTokens),
    cacheWriteTokens: toCount(usage.cacheWriteTokens),
    characters: usage.characters ?? null,
    contentScope: context.contentScope ?? "shared",
    contentWritingId: isUuid(context.writingId) ? context.writingId : null,
    costUsd: provenance.costUsd ?? null,
    createdAt: new Date(provenance.generatedAt),
    credential: provenance.credential ?? null,
    failed: pending ? null : (failed ?? false),
    ...(pending && { id: provenance.runId }),
    gatewayCostUsd: provenance.gatewayCostUsd ?? null,
    goalId: isUuid(context.goalId) ? context.goalId : null,
    images: usage.images ?? null,
    inputTokens: toCount(usage.inputTokens),
    latencyMs: provenance.latencyMs,
    model: provenance.model,
    outputTokens: toCount(usage.outputTokens),
    payerOrganizationId: isUuid(context.schoolId) ? context.schoolId : null,
    promptVersion: provenance.promptVersion,
    provider: provenance.provider,
    reasoningTokens: toCount(usage.reasoningTokens),
    requestedModel: provenance.requestedModel,
    runId: provenance.runId,
    serviceTier: provenance.serviceTier ?? null,
    task,
    traceId: context.traceId ?? null,
    userId: isUuid(context.distinctId) ? context.distinctId : null,
  };
}

async function findLinkedIds(rows: readonly AiCallRow[], client: TransactionClient) {
  const userIds = [...new Set(rows.flatMap((row) => (row.userId ? [row.userId] : [])))];
  const goalIds = [...new Set(rows.flatMap((row) => (row.goalId ? [row.goalId] : [])))];

  const [users, goals] = await Promise.all([
    client.query.users.findMany({ columns: { id: true }, where: { id: { in: [...userIds] } } }),
    client.query.goals.findMany({
      columns: { id: true, userId: true },
      where: { id: { in: [...goalIds] } },
    }),
  ]);

  return {
    goalOwners: new Map(goals.map((goal) => [goal.id, goal.userId])),
    userIds: new Set(users.map((user) => user.id)),
  };
}

/** A learner or goal deleted while the call ran is left out, or the goal's present owner named. */
export async function withLinkedIds(
  rows: readonly AiCallRow[],
  client: TransactionClient = db,
): Promise<AiCallRow[]> {
  const linked = await findLinkedIds(rows, client);

  return rows.map((row) => {
    const goalOwner = row.goalId ? linked.goalOwners.get(row.goalId) : undefined;

    return {
      ...row,
      goalId: goalOwner ? row.goalId : null,
      userId: row.userId && linked.userIds.has(row.userId) ? row.userId : (goalOwner ?? null),
    };
  });
}

/** The final batch replaces its unfinished rows atomically, even after the sweep marked one failed. */
async function saveBatch(rows: AiCallRow[]) {
  const finished = rows.flatMap((row) =>
    row.failed !== null && isUuid(row.runId) ? [row.runId] : [],
  );

  if (finished.length === 0) {
    if (rows.length > 0) {
      await db.insert(tables.aiCalls).values(rows);
    }

    return;
  }

  await db.transaction(async (tx) => {
    await tx
      .delete(tables.aiCalls)
      .where(matching.aiCalls({ id: { in: finished }, runId: { in: finished } }));

    await tx.insert(tables.aiCalls).values(rows);
  });
}

export async function writeAiCalls(rows: readonly AiCallRow[]): Promise<void> {
  try {
    await saveBatch([...rows]);
  } catch (error) {
    if (!isForeignKeyError(error)) {
      throw error;
    }

    await saveBatch(await withLinkedIds(rows));
  }
}
