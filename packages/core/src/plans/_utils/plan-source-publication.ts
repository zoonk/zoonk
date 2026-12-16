import "server-only";
import { type TransactionClient } from "@zoonk/db";
import { type PlanInputRoots, planInputSources } from "./plan-input-dependencies";

/**
 * Lessons first, then skills, each in id order, so two writers wait for each other instead of
 * deadlocking. The lock is the one a key-preserving update takes, so rows that only reference them
 * (answers, items) still insert.
 */
export async function lockSourceRoots(tx: TransactionClient, roots: PlanInputRoots): Promise<void> {
  const { chapterIds = [], lessonIds = [], skillIds = [] } = roots;

  if (chapterIds.length > 0 || lessonIds.length > 0) {
    await tx.$queryRaw`
      WITH ${planInputSources(roots)}
      SELECT id FROM library_lessons WHERE id IN (SELECT id FROM source_lessons)
      ORDER BY id FOR NO KEY UPDATE
    `;
  }

  if (chapterIds.length > 0 || lessonIds.length > 0 || skillIds.length > 0) {
    await tx.$queryRaw`
      WITH ${planInputSources(roots)}
      SELECT id FROM skills WHERE id IN (SELECT id FROM source_skills)
      ORDER BY id FOR NO KEY UPDATE
    `;
  }
}

export async function lockSourceBlueprint(
  tx: TransactionClient,
  blueprintId: string,
): Promise<void> {
  await tx.$queryRaw`SELECT id FROM exam_blueprints WHERE id = ${blueprintId}::uuid FOR NO KEY UPDATE`;
}
