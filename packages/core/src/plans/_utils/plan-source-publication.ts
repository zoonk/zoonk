import "server-only";
import { type TransactionClient, sql } from "@zoonk/db";

/** Call before reading a blueprint, its words or its shared graphs to write what they become. */
export async function lockSourceBlueprint(
  tx: TransactionClient,
  blueprintId: string,
): Promise<void> {
  await tx.execute(
    sql`SELECT id FROM exam_blueprints WHERE id = ${blueprintId}::uuid FOR NO KEY UPDATE`,
  );
}
