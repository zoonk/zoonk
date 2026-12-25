import "server-only";
import { sql, type TransactionClient } from "@zoonk/db";

/** Held while somebody's list is worked out, so two writes that give at once don't both add to it. */
export async function lockPeople(
  tx: TransactionClient,
  { organizationId, personIds }: { organizationId: string; personIds: readonly string[] },
): Promise<void> {
  await tx.execute(sql`
    SELECT 1 FROM teams_people
    WHERE organization_id = ${organizationId}::uuid AND id = ANY(${sql.param([...personIds])}::uuid[])
    ORDER BY id FOR NO KEY UPDATE`);
}

/**
 * Held while a work is finished, so two devices that end together finish it once. Always after its person, or two
 * writes that hold one each wait for the other. False when it isn't there.
 */
export async function lockWork(
  tx: TransactionClient,
  { organizationId, workId }: { organizationId: string; workId: string },
): Promise<boolean> {
  const rows = (
    await tx.execute<unknown>(sql`
    SELECT 1 FROM teams_works
    WHERE organization_id = ${organizationId}::uuid AND id = ${workId}::uuid FOR NO KEY UPDATE`)
  ).rows;

  return rows.length > 0;
}

/** Held while a record is corrected, so two people who press at once don't both take its place. */
export async function lockProof(
  tx: TransactionClient,
  { organizationId, proofId }: { organizationId: string; proofId: string },
): Promise<void> {
  await tx.execute(sql`
    SELECT 1 FROM teams_proofs
    WHERE organization_id = ${organizationId}::uuid AND id = ${proofId}::uuid FOR NO KEY UPDATE`);
}
