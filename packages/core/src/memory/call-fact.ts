import "server-only";
import { type Filter, type MemoryCategory, type TransactionClient, asc, desc } from "@zoonk/db";
import { MS_PER_DAY } from "@zoonk/utils/date";
import { isMemoryEnabled } from "./_utils/memory-access";
import { currentFactsWhere } from "./_utils/memory-fact-view";

const CALL_FACT_CATEGORIES: MemoryCategory[] = ["goals", "background", "routine", "context"];

const FACT_REST_DAYS = 14;

/**
 * Only what the learner said about their own life, never a study pattern, a preference or a
 * sensitive fact.
 */
function callFactsWhere({ now, userId }: { now: Date; userId: string }) {
  return {
    ...currentFactsWhere({ now, userId }),
    category: { in: [...CALL_FACT_CATEGORIES] },
    origin: "said",
    sensitive: false,
  } satisfies Filter<"memoryFacts">;
}

function findLastPracticeCall({
  transaction,
  userId,
}: {
  transaction: TransactionClient;
  userId: string;
}) {
  return transaction.query.languageConversations
    .findFirst({
      columns: { memoryFactId: true },
      orderBy: (row) => [desc(row.createdAt), desc(row.id)],
      where: { kind: "practice", userId },
    })
    .then((row) => row ?? null);
}

function findRestedFact({
  now,
  transaction,
  userId,
}: {
  now: Date;
  transaction: TransactionClient;
  userId: string;
}) {
  const restedSince = new Date(now.getTime() - FACT_REST_DAYS * MS_PER_DAY);

  // Postgres puts a fact with no end date last.
  return transaction.query.memoryFacts.findFirst({
    columns: { id: true },
    orderBy: (row) => [asc(row.expiresAt), desc(row.createdAt), desc(row.id)],
    where: {
      ...callFactsWhere({ now, userId }),
      NOT: { conversations: { createdAt: { gte: restedSince } } },
    },
  });
}

/**
 * The fact a new practice call's character may bring up: at most every other call, never the same
 * fact twice in 14 days, and a dated one (a trip, an interview) before the newest. Call it under the
 * learner lock of the transaction that creates the call, so two calls started at once can't both
 * carry a fact.
 */
export async function findFactForCall({
  now,
  transaction,
  userId,
}: {
  now: Date;
  transaction: TransactionClient;
  userId: string;
}): Promise<string | null> {
  const [enabled, lastCall, fact] = await Promise.all([
    isMemoryEnabled(userId, transaction),
    findLastPracticeCall({ transaction, userId }),
    findRestedFact({ now, transaction, userId }),
  ]);

  if (!enabled || lastCall?.memoryFactId) {
    return null;
  }

  return fact?.id ?? null;
}

/**
 * The call's fact while it still fits a call and memory is on, so one deleted, expired or reworded
 * since the call started stays out. Call it under the learner lock, so a memory change holding the
 * lock is seen.
 */
export async function readCallNote({
  conversationId,
  now,
  transaction,
  userId,
}: {
  conversationId: string;
  now: Date;
  transaction: TransactionClient;
  userId: string;
}): Promise<string | undefined> {
  const [enabled, fact] = await Promise.all([
    isMemoryEnabled(userId, transaction),
    transaction.query.memoryFacts.findFirst({
      columns: { statement: true },
      where: { ...callFactsWhere({ now, userId }), conversations: { id: conversationId } },
    }),
  ]);

  return enabled ? fact?.statement : undefined;
}
