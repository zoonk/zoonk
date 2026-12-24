import { type TransactionClient, queryRows, sql } from "@zoonk/db";

const BILL_LOCK_NAMESPACE = 51_874;
const PLAN_LOCK_NAMESPACE = 51_875;

/**
 * Every change to a company's holds, charges and periods takes this lock first, after any learner
 * lock, so two starts can't both take the last of a limit and no charge lands on a closing bill.
 */
export async function lockBill(tx: TransactionClient, organizationId: string): Promise<void> {
  await queryRows(
    sql`SELECT pg_advisory_xact_lock(${BILL_LOCK_NAMESPACE}::int, hashtext(${organizationId}))::text`,
    {},
    tx,
  );
}

/**
 * Held from before a plan is read from Stripe until it's saved, so of two reads the later one is
 * always what stays. Taken before the bill's lock.
 */
export async function lockPlan(tx: TransactionClient, stripeSubscriptionId: string): Promise<void> {
  await queryRows(
    sql`SELECT pg_advisory_xact_lock(${PLAN_LOCK_NAMESPACE}::int, hashtext(${stripeSubscriptionId}))::text`,
    {},
    tx,
  );
}
