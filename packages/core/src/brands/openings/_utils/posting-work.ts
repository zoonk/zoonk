import "server-only";
import { createHash } from "node:crypto";
import { type TransactionClient, db, sql, tables } from "@zoonk/db";

/** After this many runs a flaw no retry fixes stops costing anything, until the posting changes. */
const MAX_FAILURES = 3;

/** One piece of work on a posting: `id` says what's done to what, and `revision` what it reads. */
export type PostingWork = { id: string; organizationId: string; revision: string };

/** The same for the same parts in any order. */
export function toRevision(parts: readonly string[]): string {
  return createHash("sha256").update(JSON.stringify(parts.toSorted())).digest("hex");
}

/** Leaves out what was done, or failed too often, on what each would read now. */
export async function keepOwed<Owed extends { work: PostingWork }>(
  owed: readonly Owed[],
): Promise<Owed[]> {
  if (owed.length === 0) {
    return [];
  }

  const rows = await db.query.postingWork.findMany({
    where: { id: { in: owed.map(({ work }) => work.id) } },
  });

  const settled = new Map(
    rows
      .filter(({ doneAt, failures }) => doneAt !== null || failures >= MAX_FAILURES)
      .map(({ id, revision }) => [id, revision]),
  );

  return owed.filter(({ work }) => settled.get(work.id) !== work.revision);
}

/** In the transaction that saves what it made, for work whose result doesn't show it was done. */
export async function finishPostingWork(tx: TransactionClient, work: PostingWork): Promise<void> {
  const done = { doneAt: new Date(), failures: 0, revision: work.revision };

  await tx
    .insert(tables.postingWork)
    .values({ ...work, ...done })
    .onConflictDoUpdate({ set: done, target: tables.postingWork.id });
}

export async function countPostingFailure(work: PostingWork): Promise<void> {
  const { failures, id, revision } = tables.postingWork;

  await db
    .insert(tables.postingWork)
    .values({ ...work, failures: 1 })
    .onConflictDoUpdate({
      set: {
        doneAt: null,
        failures: sql`CASE WHEN ${revision} = EXCLUDED.revision THEN ${failures} + 1 ELSE 1 END`,
        revision: work.revision,
      },
      target: id,
    });
}
