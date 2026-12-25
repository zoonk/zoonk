import "server-only";
import { type MemoryFact, type TransactionClient, db, foundRow, matching, tables } from "@zoonk/db";
import { revalidateCacheTags } from "../cache/revalidate-cache-tags";
import { getMemoryCacheTag } from "../cache/tags";
import { markLearnerChanged } from "../learner/_utils/mark-learner-changed";
import { getSession } from "../users/get-session";
import { forgetExampleLines } from "./_utils/forget-example-lines";
import { toMemoryFactView } from "./_utils/memory-fact-view";
import { restoreRemovedMemoryFact } from "./_utils/memory-writes";
import {
  type MemoryChangeReference,
  type MemoryFactView,
  type MemoryUndoInput,
} from "./memory-contract";

type UndoneChange = { removedFactId: string | null; restored: MemoryFact | null };

export type MemoryUndoResult =
  | { removedFactIds: string[]; restored: MemoryFactView[]; status: "undone" }
  | { status: "conflict" | "unauthorized" };

/** Thrown inside the transaction so one change that can't be undone rolls back the others. */
class MemoryUndoConflictError extends Error {
  constructor() {
    super("A memory change was already undone or has changed since.");
    this.name = "MemoryUndoConflictError";
  }
}

async function takeBackAddedFact({
  factId,
  transaction,
  userId,
}: {
  factId: string;
  transaction: TransactionClient;
  userId: string;
}) {
  const count =
    (
      await transaction
        .update(tables.memoryFacts)
        .set({ deletedAt: new Date(), status: "deleted" })
        .where(matching.memoryFacts({ id: factId, status: "active", userId }))
    ).rowCount ?? 0;

  if (count === 0) {
    throw new MemoryUndoConflictError();
  }

  await forgetExampleLines({ client: transaction, userId });
}

async function restoreReplacedFact({
  factId,
  previousFactId,
  transaction,
  userId,
}: {
  factId: string;
  previousFactId: string;
  transaction: TransactionClient;
  userId: string;
}): Promise<MemoryFact> {
  const count =
    (
      await transaction
        .update(tables.memoryFacts)
        .set({ status: "active", supersededById: null })
        .where(
          matching.memoryFacts({
            id: previousFactId,
            status: "superseded",
            supersededById: factId,
            userId,
          }),
        )
    ).rowCount ?? 0;

  if (count === 0) {
    throw new MemoryUndoConflictError();
  }

  await takeBackAddedFact({ factId, transaction, userId });
  return transaction.query.memoryFacts.findFirst({ where: { id: previousFactId } }).then(foundRow);
}

async function restoreRemovedFact({
  previousFactId,
  transaction,
  userId,
}: {
  previousFactId: string;
  transaction: TransactionClient;
  userId: string;
}): Promise<MemoryFact> {
  const restored = await restoreRemovedMemoryFact({ factId: previousFactId, transaction, userId });

  if (!restored) {
    throw new MemoryUndoConflictError();
  }

  return restored;
}

async function undoChange({
  change,
  transaction,
  userId,
}: {
  change: MemoryChangeReference;
  transaction: TransactionClient;
  userId: string;
}): Promise<UndoneChange> {
  const { factId, previousFactId } = change;

  if (factId && previousFactId) {
    const restored = await restoreReplacedFact({ factId, previousFactId, transaction, userId });
    return { removedFactId: factId, restored };
  }

  if (factId) {
    await takeBackAddedFact({ factId, transaction, userId });
    return { removedFactId: factId, restored: null };
  }

  if (!previousFactId) {
    throw new MemoryUndoConflictError();
  }

  const restored = await restoreRemovedFact({ previousFactId, transaction, userId });
  return { removedFactId: null, restored };
}

async function undoInOrder({
  changes,
  transaction,
  userId,
}: {
  changes: readonly MemoryChangeReference[];
  transaction: TransactionClient;
  userId: string;
}): Promise<UndoneChange[]> {
  const undone: UndoneChange[] = [];

  for (const change of changes.toReversed()) {
    // eslint-disable-next-line no-await-in-loop -- Each undo reads the state the previous one left.
    undone.push(await undoChange({ change, transaction, userId }));
  }

  return undone;
}

/** All or nothing: when one change was already undone or changed since, none are undone. */
export async function undoMemoryChanges(input: MemoryUndoInput): Promise<MemoryUndoResult> {
  const session = await getSession();

  if (!session) {
    return { status: "unauthorized" };
  }

  const userId = session.user.id;

  if (input.changes.length === 0) {
    return { removedFactIds: [], restored: [], status: "undone" };
  }

  const result = await db
    .transaction(async (transaction) => {
      await markLearnerChanged(transaction, { planInputs: false, userId });
      return undoInOrder({ changes: input.changes, transaction, userId });
    })
    .catch((error: unknown) => {
      if (error instanceof MemoryUndoConflictError) {
        return null;
      }

      throw error;
    });

  if (!result) {
    return { status: "conflict" };
  }

  revalidateCacheTags([getMemoryCacheTag(userId)]);

  return {
    removedFactIds: result.flatMap((change) => change.removedFactId ?? []),
    restored: result.flatMap((change) =>
      change.restored ? [toMemoryFactView(change.restored)] : [],
    ),
    status: "undone",
  };
}
