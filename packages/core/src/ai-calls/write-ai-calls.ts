import "server-only";
import { type AiGeneration } from "@zoonk/ai/provenance/ai-generation-sink";
import {
  type NewRow,
  type TransactionClient,
  and,
  isPrismaForeignKeyError,
  prisma,
} from "@zoonk/db";
import { isUuid } from "@zoonk/utils/uuid";

export type AiCallRow = NewRow<"AiCall">;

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

async function findLinkedIds(rows: readonly AiCallRow[], db: TransactionClient) {
  const userIds = [...new Set(rows.flatMap((row) => (row.userId ? [row.userId] : [])))];
  const goalIds = [...new Set(rows.flatMap((row) => (row.goalId ? [row.goalId] : [])))];

  const [users, goals] = await Promise.all([
    db.orm.public.User.where((row) => row.id.in(userIds))
      .select("id")
      .all(),
    db.orm.public.Goal.where((row) => row.id.in(goalIds))
      .select("id", "userId")
      .all(),
  ]);

  return {
    goalOwners: new Map(goals.map((goal) => [goal.id, goal.userId])),
    userIds: new Set(users.map((user) => user.id)),
  };
}

/** A learner or goal deleted while the call ran is left out, or the goal's present owner named. */
export async function withLinkedIds(
  rows: readonly AiCallRow[],
  db: TransactionClient = prisma,
): Promise<AiCallRow[]> {
  const linked = await findLinkedIds(rows, db);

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
    await prisma.orm.public.AiCall.createAndCount(rows);
    return;
  }

  await prisma.transaction(async (tx) => {
    await tx.orm.public.AiCall.where((row) =>
      and(row.id.in(finished), row.runId.in(finished)),
    ).deleteAndCount();

    await tx.orm.public.AiCall.createAndCount(rows);
  });
}

export async function writeAiCalls(rows: readonly AiCallRow[]): Promise<void> {
  try {
    await saveBatch([...rows]);
  } catch (error) {
    if (!isPrismaForeignKeyError(error)) {
      throw error;
    }

    await saveBatch(await withLinkedIds(rows));
  }
}
