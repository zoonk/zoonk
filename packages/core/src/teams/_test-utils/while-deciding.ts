import { type TransactionClient } from "@zoonk/db";
import { holdLock, waitForBlockedStatement } from "../../_test-utils/learner-lock";
import { type SystemDb, systemDb } from "../access/system-db";
import { lockCompany } from "../people/_utils/lock-company";

const ANYTHING = /./u;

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
  const deciding = holdLock({
    lock: async (tx) => {
      await lockCompany(tx, organizationId);
      await decide({ db: systemDb(tx, organizationId), tx });
    },
  });

  const pid = await deciding.pid;
  const acting = act();
  const blocked = waitForBlockedStatement(pid, ANYTHING);
  // What doesn't wait for the decision ends first, and this gives up later.
  blocked.catch(() => null);

  try {
    await Promise.race([acting, blocked]);
  } finally {
    deciding.release();
    await deciding.done;
  }

  return acting;
}
