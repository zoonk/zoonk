import "server-only";
import {
  type MemoryCategory,
  type MemoryFact,
  type MemoryOrigin,
  type TransactionClient,
} from "@zoonk/db";
import { hasNonSensitiveBackground } from "../../goals/_utils/goal-audience-evidence";
import { oweAudienceBackgroundReview } from "../../goals/_utils/release-goal-audience-waits";
import { unchanged, writeLearnerChange } from "../../learner/_utils/write-learner-change";
import { type MemorySource } from "../memory-contract";
import { forgetExampleLines } from "./forget-example-lines";
import { isMemoryEnabled } from "./memory-access";
import { LEARNER_CONFIDENCE } from "./memory-candidates";
import { findRepeatedFact } from "./related-memory-facts";

const MAX_HISTORY_DEPTH = 50;

export type NewMemoryFact = {
  category: MemoryCategory;
  statement: string;
  origin: MemoryOrigin;
  confidence: number;
  sensitive: boolean;
  source: MemorySource | null;
  expiresAt: Date | null;
  provenance: { generatedAt: Date; model: string; promptVersion: string; runId: string } | null;
};

function toFactData({ fact, userId }: { fact: NewMemoryFact; userId: string }) {
  return {
    category: fact.category,
    confidence: fact.confidence,
    expiresAt: fact.expiresAt,
    generatedAt: fact.provenance?.generatedAt,
    model: fact.provenance?.model,
    origin: fact.origin,
    promptVersion: fact.provenance?.promptVersion,
    runId: fact.provenance?.runId,
    sensitive: fact.sensitive,
    sourceRef: fact.source ?? undefined,
    statement: fact.statement,
    userId,
  };
}

async function canStore({
  fact,
  transaction,
  userId,
}: {
  fact: NewMemoryFact;
  transaction: TransactionClient;
  userId: string;
}) {
  if (!(await isMemoryEnabled(userId, transaction))) {
    return false;
  }

  // A concurrent candidate can commit while reconciliation waits on the model.
  return !(await findRepeatedFact({
    client: transaction,
    now: new Date(),
    statement: fact.statement,
    userId,
  }));
}

export async function addMemoryFact({
  fact,
  userId,
}: {
  fact: NewMemoryFact;
  userId: string;
}): Promise<MemoryFact | null> {
  return writeLearnerChange({ userId }, async (transaction) => {
    if (!(await canStore({ fact, transaction, userId }))) {
      return unchanged(null);
    }

    const created = await transaction.memoryFact.create({ data: toFactData({ fact, userId }) });

    if (hasNonSensitiveBackground([created])) {
      await oweAudienceBackgroundReview({ tx: transaction, userId });
    }

    return created;
  });
}

/**
 * In a call the learner may be playing a part, so a call never overrides their word elsewhere: it
 * replaces or removes only what another call said and they haven't corrected.
 */
function changeableBy(source: MemorySource | null | undefined) {
  return source?.kind === "call"
    ? { confidence: { not: LEARNER_CONFIDENCE }, sourceRef: { equals: "call", path: ["kind"] } }
    : {};
}

/**
 * Returns null, writing nothing, when memory is off, when another update already replaced or
 * removed the old fact, or when a call may not change it.
 */
export async function replaceMemoryFact({
  expectedStatement,
  fact,
  previousId,
  userId,
}: {
  expectedStatement?: string;
  fact: NewMemoryFact;
  previousId: string;
  userId: string;
}): Promise<{ fact: MemoryFact; previous: MemoryFact } | null> {
  return writeLearnerChange({ userId }, async (transaction) => {
    if (!(await canStore({ fact, transaction, userId }))) {
      return unchanged(null);
    }

    const where = {
      ...changeableBy(fact.source),
      id: previousId,
      statement: expectedStatement,
      status: "active" as const,
      userId,
    };

    const existing = await transaction.memoryFact.findFirst({ where });

    if (!existing) {
      return unchanged(null);
    }

    const created = await transaction.memoryFact.create({ data: toFactData({ fact, userId }) });

    const [previous] = await transaction.memoryFact.updateManyAndReturn({
      data: { status: "superseded", supersededById: created.id },
      where,
    });

    if (!previous) {
      return unchanged(null);
    }

    await forgetExampleLines({ client: transaction, userId });

    if (hasNonSensitiveBackground([created, previous])) {
      await oweAudienceBackgroundReview({ tx: transaction, userId });
    }

    return { fact: created, previous };
  });
}

export async function findHistoryIds({
  factId,
  status,
  transaction,
}: {
  factId: string;
  status: "deleted" | "superseded";
  transaction: TransactionClient;
}): Promise<string[]> {
  const walk = async (frontier: string[], depth: number): Promise<string[]> => {
    if (frontier.length === 0 || depth >= MAX_HISTORY_DEPTH) {
      return [];
    }

    const rows = await transaction.memoryFact.findMany({
      select: { id: true },
      where: { status, supersededById: { in: frontier } },
    });

    const ids = rows.map((row) => row.id);
    return [...ids, ...(await walk(ids, depth + 1))];
  };

  return walk([factId], 0);
}

export async function removeMemoryFact({
  by,
  expectedStatement,
  factId,
  userId,
}: {
  by?: MemorySource | null;
  expectedStatement?: string;
  factId: string;
  userId: string;
}): Promise<MemoryFact | null> {
  return writeLearnerChange({ userId }, async (transaction) => {
    if (by && !(await isMemoryEnabled(userId, transaction))) {
      return unchanged(null);
    }

    const deletedAt = new Date();

    const [removed] = await transaction.memoryFact.updateManyAndReturn({
      data: { deletedAt, status: "deleted" },
      where: {
        ...changeableBy(by),
        id: factId,
        statement: expectedStatement,
        status: "active",
        userId,
      },
    });

    if (!removed) {
      return unchanged(null);
    }

    const historyIds = await findHistoryIds({ factId, status: "superseded", transaction });

    await Promise.all([
      transaction.memoryFact.updateMany({
        data: { deletedAt, status: "deleted" },
        where: { id: { in: historyIds }, userId },
      }),
      forgetExampleLines({ client: transaction, userId }),
    ]);

    if (hasNonSensitiveBackground([removed])) {
      await oweAudienceBackgroundReview({ tx: transaction, userId });
    }

    return removed;
  });
}

export async function restoreRemovedMemoryFact({
  factId,
  transaction,
  userId,
}: {
  factId: string;
  transaction: TransactionClient;
  userId: string;
}): Promise<MemoryFact | null> {
  const fact = await transaction.memoryFact.findFirst({
    where: { id: factId, status: "deleted", supersededById: null, userId },
  });

  if (!fact) {
    return null;
  }

  const historyIds = await findHistoryIds({ factId, status: "deleted", transaction });

  const [restored] = await Promise.all([
    transaction.memoryFact.update({
      data: { deletedAt: null, status: "active" },
      where: { id: factId },
    }),
    transaction.memoryFact.updateMany({
      data: { deletedAt: null, status: "superseded" },
      where: { deletedAt: fact.deletedAt, id: { in: historyIds }, userId },
    }),
  ]);

  if (hasNonSensitiveBackground([restored])) {
    await oweAudienceBackgroundReview({ tx: transaction, userId });
  }

  return restored;
}
