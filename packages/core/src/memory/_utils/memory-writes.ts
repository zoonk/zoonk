import "server-only";
import {
  type Filter,
  type MemoryCategory,
  type MemoryFact,
  type MemoryOrigin,
  type TransactionClient,
  all,
  and,
  found,
  jsonAt,
} from "@zoonk/db";
import { hasNonSensitiveBackground } from "../../goals/_utils/goal-audience-evidence";
import { oweAudienceBackgroundReview } from "../../goals/_utils/owe-audience-judgments";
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

    const created = await transaction.orm.public.MemoryFact.create(toFactData({ fact, userId }));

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
function changeableBy(source: MemorySource | null | undefined): Filter<"MemoryFact"> {
  return (fact, tools) =>
    source?.kind === "call"
      ? and(
          fact.confidence.neq(LEARNER_CONFIDENCE),
          jsonAt(tools, fact.sourceRef, ["kind"]).eq("call"),
        )
      : all();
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

    const replaceable = transaction.orm.public.MemoryFact.where({
      id: previousId,
      status: "active",
      userId,
    })
      .where(changeableBy(fact.source))
      .with(
        (query) => expectedStatement !== undefined && query.where({ statement: expectedStatement }),
      );

    const existing = await replaceable.first();

    if (!existing) {
      return unchanged(null);
    }

    const created = await transaction.orm.public.MemoryFact.create(toFactData({ fact, userId }));

    const [previous] = await replaceable.updateAll({
      status: "superseded",
      supersededById: created.id,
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

    const rows = await transaction.orm.public.MemoryFact.where((row) =>
      and(row.status.eq(status), row.supersededById.in(frontier)),
    )
      .select("id")
      .all();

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

    const [removed] = await transaction.orm.public.MemoryFact.where({
      id: factId,
      status: "active",
      userId,
    })
      .where(changeableBy(by))
      .with(
        (query) => expectedStatement !== undefined && query.where({ statement: expectedStatement }),
      )
      .updateAll({ deletedAt, status: "deleted" });

    if (!removed) {
      return unchanged(null);
    }

    const historyIds = await findHistoryIds({ factId, status: "superseded", transaction });

    await Promise.all([
      transaction.orm.public.MemoryFact.where((row) =>
        and(row.id.in(historyIds), row.userId.eq(userId)),
      ).updateAndCount({ deletedAt, status: "deleted" }),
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
  const fact = await transaction.orm.public.MemoryFact.where({
    id: factId,
    status: "deleted",
    supersededById: null,
    userId,
  }).first();

  if (!fact) {
    return null;
  }

  const historyIds = await findHistoryIds({ factId, status: "deleted", transaction });

  const [restored] = await Promise.all([
    found(
      transaction.orm.public.MemoryFact.where({ id: factId }).updateAll({
        deletedAt: null,
        status: "active",
      }),
    ),
    transaction.orm.public.MemoryFact.where({ deletedAt: fact.deletedAt, userId })
      .where((row) => row.id.in(historyIds))
      .updateAndCount({ deletedAt: null, status: "superseded" }),
  ]);

  if (hasNonSensitiveBackground([restored])) {
    await oweAudienceBackgroundReview({ tx: transaction, userId });
  }

  return restored;
}
