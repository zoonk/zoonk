import "server-only";
import { type TransactionClient, sql } from "@zoonk/db";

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
 * Held while works are finished, so two devices that end together finish one once. Always after their people, or two
 * writes that hold one each wait for the other. It answers the ones that are there.
 */
export async function lockWorks(
  tx: TransactionClient,
  { organizationId, workIds }: { organizationId: string; workIds: readonly string[] },
): Promise<{ id: string; personId: string }[]> {
  const { rows } = await tx.execute<{ id: string; personId: string }>(sql`
    SELECT id, person_id AS "personId" FROM teams_works
    WHERE organization_id = ${organizationId}::uuid AND id = ANY(${sql.param([...workIds])}::uuid[])
    ORDER BY id FOR NO KEY UPDATE`);

  return rows;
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
