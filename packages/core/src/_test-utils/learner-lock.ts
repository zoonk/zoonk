import { setTimeout } from "node:timers/promises";
import { type TransactionClient, db, sql } from "@zoonk/db";
import { markLearnerChanged } from "../learner/_utils/mark-learner-changed";

export const LEARNER_LOCK = /FROM users WHERE id = \S+::uuid FOR NO KEY UPDATE/u;
export const TEAM_LOCK = /FROM organizations WHERE id = \S+::uuid FOR NO KEY UPDATE/u;

const LOCK_WAIT_MS = 10_000;
const POLL_INTERVAL_MS = 50;

async function countBlockedStatements(holderPID: number, statement: RegExp): Promise<number> {
  // A second contender for the same row waits behind the first one, not the holder itself.
  const blocked = (
    await db.execute<{ query: string }>(sql`
    WITH RECURSIVE waiting(pid) AS (
      SELECT pid FROM pg_stat_activity WHERE ${holderPID}::int = ANY(pg_blocking_pids(pid))
      UNION
      SELECT activity.pid FROM pg_stat_activity AS activity
      JOIN waiting ON waiting.pid = ANY(pg_blocking_pids(activity.pid))
    )
    SELECT query FROM pg_stat_activity WHERE pid IN (SELECT pid FROM waiting)
  `)
  ).rows;

  return blocked.filter(({ query }) => statement.test(query)).length;
}

/**
 * PostgreSQL can briefly report a blocked waiter's previous statement, so keep polling. Not with
 * `vi.waitFor` or `expect.poll`: they advance fake timers between checks, which moves a frozen clock
 * (https://vitest.dev/guide/mocking/timers#automatic-advancing).
 */
export async function waitForBlockedStatement(
  holderPID: number,
  statement: RegExp,
  count = 1,
): Promise<void> {
  const deadline = performance.now() + LOCK_WAIT_MS;

  // oxlint-disable-next-line no-await-in-loop -- Each check reads the waiters as they are now.
  while ((await countBlockedStatements(holderPID, statement)) < count) {
    if (performance.now() > deadline) {
      throw new Error(
        `Fewer than ${count} ${statement} statements waited on backend ${holderPID}.`,
      );
    }

    // oxlint-disable-next-line no-await-in-loop -- Polls until the waiters reach the lock.
    await setTimeout(POLL_INTERVAL_MS);
  }
}

/** A write that stays open until it's released, as one that takes long does. */
export function holdLock({
  beforeCommit,
  lock,
  timeoutMs,
}: {
  beforeCommit?: (tx: TransactionClient) => Promise<unknown>;
  lock: (tx: TransactionClient) => Promise<unknown>;
  timeoutMs?: number;
}) {
  const held = Promise.withResolvers<number>();
  const released = Promise.withResolvers<null>();

  const done = db.transaction(
    async (tx) => {
      await lock(tx);

      const [backend] = (await tx.execute<{ pid: number }>(sql`SELECT pg_backend_pid() AS pid`))
        .rows;

      held.resolve(backend?.pid ?? 0);
      await released.promise;
      await beforeCommit?.(tx);
    },
    { timeoutMs },
  );

  done.catch((error: unknown) => held.reject(error));

  return { done, pid: held.promise, release: () => released.resolve(null) };
}

/**
 * Starts each run once the one before it waits for `lock`, so all of them have read what was there
 * before any of them writes. `meanwhile` happens while they wait. A file whose `lock` other files
 * take too belongs in `SHARED_LOCK_TESTS` (`vitest.config.mts`), or their waits count as its runs'.
 */
export async function runTogether<Result>({
  lock,
  meanwhile,
  runs,
  statement,
}: {
  lock: (tx: TransactionClient) => Promise<unknown>;
  meanwhile?: () => Promise<unknown>;
  runs: readonly (() => Promise<Result>)[];
  /** How the runs ask for `lock`. */
  statement: RegExp;
}): Promise<Result[]> {
  const gate = holdLock({ lock });
  const pid = await gate.pid;
  const started: Promise<Result>[] = [];

  try {
    for (const run of runs) {
      const running = run();
      started.push(running);

      // oxlint-disable-next-line no-await-in-loop -- The next starts only once this one waits.
      await Promise.race([
        waitForBlockedStatement(pid, statement, started.length),
        running.then(() => {
          throw new Error(`A run ended without waiting at ${statement}.`);
        }),
      ]);
    }

    await meanwhile?.();
  } finally {
    gate.release();
    await Promise.allSettled([gate.done, ...started]);
  }

  return Promise.all(started);
}

export function holdLearnerLock({
  beforeCommit,
  userId,
}: {
  beforeCommit?: (tx: TransactionClient) => Promise<unknown>;
  userId: string;
}) {
  return holdLock({ beforeCommit, lock: (tx) => markLearnerChanged(tx, { userId }) });
}

export function holdPlanLock({
  beforeCommit,
  planId,
}: {
  beforeCommit?: (tx: TransactionClient) => Promise<unknown>;
  planId: string;
}) {
  return holdLock({
    beforeCommit,
    lock: (tx) => tx.execute(sql`SELECT id FROM plans WHERE id = ${planId}::uuid FOR UPDATE`),
  });
}

export function holdSourceLock(sourceId: string) {
  return holdLock({
    lock: (tx) =>
      tx.execute(sql`SELECT id FROM sources WHERE id = ${sourceId}::uuid FOR NO KEY UPDATE`),
  });
}

export function holdLessonLock(lessonId: string) {
  return holdLock({
    lock: (tx) =>
      tx.execute(sql`SELECT id FROM library_lessons WHERE id = ${lessonId}::uuid FOR UPDATE`),
  });
}

export function holdChapterMapsLock() {
  return holdLock({ lock: (tx) => tx.execute(sql`LOCK TABLE chapter_mind_maps IN SHARE MODE`) });
}

export function holdProductLock({
  beforeCommit,
  productId,
}: {
  beforeCommit?: (tx: TransactionClient) => Promise<unknown>;
  productId: string;
}) {
  return holdLock({
    beforeCommit,
    lock: (tx) =>
      tx.execute(sql`SELECT id FROM products WHERE id = ${productId}::uuid FOR NO KEY UPDATE`),
  });
}
