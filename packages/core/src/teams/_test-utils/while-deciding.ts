import { type TransactionClient, prisma } from "@zoonk/db";
import { expect, vi } from "vitest";
import { type SystemDb, systemDb } from "../access/system-db";
import { lockCompany } from "../people/_utils/lock-company";

/** Room for a busy machine: a change that waits is let go as soon as it does. */
const WHILE_HELD = { timeout: 12_000 };
const TO_REACH_IT = { timeout: 10_000 };

/** A write that stays open until it's let go, as one that takes long does. */
export async function holdOpen(write: (tx: TransactionClient) => Promise<unknown>) {
  const written = Promise.withResolvers<number>();
  const end = Promise.withResolvers<null>();

  const ended = prisma.$transaction(async (tx) => {
    await write(tx);
    const [backend] = await tx.$queryRaw<{ pid: number }[]>`SELECT pg_backend_pid() AS pid`;
    written.resolve(backend?.pid ?? 0);
    await end.promise;
  }, WHILE_HELD);

  const pid = await Promise.race([written.promise, ended.then(() => 0)]);

  return {
    letGo: async () => {
      end.resolve(null);
      await ended;
    },
    pid,
  };
}

async function waitForBlockedBy(pid: number): Promise<void> {
  await vi.waitFor(async () => {
    const waiting = await prisma.$queryRaw<unknown[]>`
      SELECT 1 FROM pg_stat_activity AS backend
      WHERE ${pid}::int = ANY(pg_blocking_pids(backend.pid))`;

    expect(waiting).not.toHaveLength(0);
  }, TO_REACH_IT);
}

/**
 * Decides who may do what at a company, and has `act` start once that's written and before it's saved. Answers what
 * `act` does.
 */
export async function actWhileDeciding<T>({
  act,
  decide,
  organizationId,
}: {
  act: () => Promise<T>;
  decide: (given: { db: SystemDb; tx: TransactionClient }) => Promise<unknown>;
  organizationId: string;
}): Promise<T> {
  const deciding = await holdOpen(async (tx) => {
    await lockCompany(tx, organizationId);
    await decide({ db: systemDb(tx, organizationId), tx });
  });

  const acting = act();
  await Promise.race([acting, waitForBlockedBy(deciding.pid)]);
  await deciding.letGo();
  return acting;
}
