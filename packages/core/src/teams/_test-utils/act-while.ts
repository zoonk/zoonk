import { type TransactionClient } from "@zoonk/db";
import { holdLock, waitForBlockedStatement } from "../../_test-utils/learner-lock";
import { type SystemDb, systemDb } from "../access/system-db";
import { lockCompany } from "../people/_utils/lock-company";

const ANYTHING = /./u;

/** `act` starts while another write holds something, which goes on once `act` waits for it. */
export async function actWhileHeld<T>(
  act: () => Promise<T>,
  other: Parameters<typeof holdLock>[0],
): Promise<T> {
  const holding = holdLock(other);
  const pid = await holding.pid;
  const acting = act();
  const blocked = waitForBlockedStatement(pid, ANYTHING);
  // What doesn't wait for the other one ends first, and this gives up later.
  blocked.catch(() => null);

  try {
    await Promise.race([acting, blocked]);
  } finally {
    holding.release();
    await holding.done;
  }

  return acting;
}

/** `act` starts once the decision is written and before it's saved. */
export function actWhileDeciding<T>({
  act,
  decide,
  organizationId,
}: {
  act: () => Promise<T>;
  decide: (given: { db: SystemDb; tx: TransactionClient }) => Promise<unknown>;
  organizationId: string;
}): Promise<T> {
  return actWhileHeld(act, {
    lock: async (tx) => {
      await lockCompany(tx, organizationId);
      await decide({ db: systemDb(tx, organizationId), tx });
    },
  });
}
