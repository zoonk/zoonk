import "server-only";
import { isDeepStrictEqual } from "node:util";
import { type TransactionClient } from "@zoonk/db";
import { z } from "zod";
import { renameWritingNames } from "./rename-stored-names";

const storedJson = z.record(z.string(), z.json());

/**
 * A graded written answer keeps the part and subject it answered, and written practice groups a
 * learner's answers and trend by them, so they move with the exam's words.
 */
export async function renameWritingAttempts(
  tx: TransactionClient,
  {
    examBlueprintId,
    language,
    names,
  }: { examBlueprintId: string; language: string; names: ReadonlyMap<string, string> },
): Promise<void> {
  // Grading writes the answer while holding its learner, so the learners lock before the rename.
  await tx.$queryRaw`
    SELECT id FROM users WHERE id IN (
      SELECT user_id FROM goals
      WHERE exam_blueprint_id=${examBlueprintId}::uuid AND lower(split_part(replace(language,'_','-'),'-',1))=${language})
    ORDER BY id FOR NO KEY UPDATE`;

  const attempts = await tx.$queryRaw<{ id: string; answer: unknown }[]>`
    SELECT a.id, a.answer FROM attempts a
    WHERE a.user_id IN (
        SELECT user_id FROM goals
        WHERE exam_blueprint_id=${examBlueprintId}::uuid AND lower(split_part(replace(language,'_','-'),'-',1))=${language})
      AND a.answer ->> 'examBlueprintId' = ${examBlueprintId}
      AND jsonb_typeof(a.answer -> 'writing') = 'object'
    ORDER BY a.id FOR UPDATE OF a`;

  for (const attempt of attempts) {
    const answer = renameWritingNames(attempt.answer, names);

    if (!isDeepStrictEqual(answer, attempt.answer)) {
      // oxlint-disable-next-line no-await-in-loop -- One transaction's connection runs one query at a time.
      await tx.attempt.update({
        data: { answer: storedJson.parse(answer) },
        where: { id: attempt.id },
      });
    }
  }
}
