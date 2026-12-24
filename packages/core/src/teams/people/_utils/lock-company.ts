import "server-only";
import { type TransactionClient } from "@zoonk/db";

const COMPANY_LOCK_NAMESPACE = 51_887;
const STAY_LOCK_NAMESPACE = 51_888;

// Every key is made from the ids as Postgres writes them: one sent in capitals names the same company.

/** Writes under way that hold their company with others, or only somebody's own stay there. */
const ordinary = new WeakSet<TransactionClient>();

/**
 * Holds the company alone, for what changes who's there or who may do what: from before anybody is read until the
 * write ends. First in a write, before the people's locks and the bill's. Two ordinary changes that took it halfway
 * would each wait for the other.
 */
export async function lockCompany(tx: TransactionClient, organizationId: string): Promise<void> {
  if (ordinary.has(tx)) {
    throw new Error("A change that opens or ends a stay declares `changesPeople: true`.");
  }

  await tx.$queryRaw`
    SELECT pg_advisory_xact_lock(
      ${COMPANY_LOCK_NAMESPACE}::int, hashtext(${organizationId}::uuid::text))::text`;
}

/**
 * Holds the company with every other ordinary change, before whoever asks is read, so nobody acts with a role
 * somebody else is taking away. They never wait for each other.
 */
export async function shareCompany(tx: TransactionClient, organizationId: string): Promise<void> {
  ordinary.add(tx);

  await tx.$queryRaw`
    SELECT pg_advisory_xact_lock_shared(
      ${COMPANY_LOCK_NAMESPACE}::int, hashtext(${organizationId}::uuid::text))::text`;
}

/**
 * Holds somebody's own stay while they change something of theirs. It waits only for that stay to end, and never
 * for what else changes in the company, so a lesson is saved while five hundred people come in.
 */
export async function shareOwnStay(
  tx: TransactionClient,
  { organizationId, userId }: { organizationId: string; userId: string },
): Promise<void> {
  ordinary.add(tx);

  await tx.$queryRaw`
    SELECT pg_advisory_xact_lock_shared(
      ${STAY_LOCK_NAMESPACE}::int,
      hashtext(${organizationId}::uuid::text || ${userId}::uuid::text))::text`;
}

/** Waits for what they're saving themselves, and lets them save nothing more. Under the company's lock. */
export async function lockStays(
  tx: TransactionClient,
  { organizationId, userIds }: { organizationId: string; userIds: readonly string[] },
): Promise<void> {
  await tx.$queryRaw`
    SELECT pg_advisory_xact_lock(
      ${STAY_LOCK_NAMESPACE}::int, hashtext(${organizationId}::uuid::text || user_id::text))::text
    FROM unnest(${[...userIds]}::uuid[]) AS user_id`;
}
