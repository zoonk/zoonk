import "server-only";
import { type TransactionClient } from "@zoonk/db";

/** Call before reading a blueprint, its words or its shared graphs to write what they become. */
export async function lockSourceBlueprint(
  tx: TransactionClient,
  blueprintId: string,
): Promise<void> {
  await tx.$queryRaw`SELECT id FROM exam_blueprints WHERE id = ${blueprintId}::uuid FOR NO KEY UPDATE`;
}
