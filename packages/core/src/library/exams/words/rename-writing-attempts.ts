import "server-only";
import { isDeepStrictEqual } from "node:util";
import { type TransactionClient, eq, foundRow, sql, tables } from "@zoonk/db";
import { z } from "zod";
import { type PartNames, renameWritingNames } from "./rename-stored-names";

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
  }: { examBlueprintId: string; language: string; names: PartNames },
): Promise<void> {
  // Grading writes the answer while holding its learner, so the learners lock before the rename.
  await tx.execute(sql`
    SELECT id FROM users WHERE id IN (
      SELECT user_id FROM goals
      WHERE exam_blueprint_id=${examBlueprintId}::uuid AND lower(split_part(replace(language,'_','-'),'-',1))=${language})
    ORDER BY id FOR NO KEY UPDATE`);

  // An answer belongs to the goal of the study session or mock it was given in: a learner can have
  // goals for the same exam in two languages, and only this language's names change.
  const { rows: attempts } = await tx.execute<{ id: string; answer: unknown }>(sql`
    SELECT a.id, a.answer FROM attempts a
    LEFT JOIN study_sessions session ON session.id = a.study_session_id
    LEFT JOIN mock_exams mock ON mock.id = a.mock_exam_id
    JOIN goals goal ON goal.id = COALESCE(mock.goal_id, session.goal_id)
    WHERE goal.exam_blueprint_id=${examBlueprintId}::uuid
      AND lower(split_part(replace(goal.language,'_','-'),'-',1))=${language}
      AND a.answer ->> 'examBlueprintId' = ${examBlueprintId}
      AND jsonb_typeof(a.answer -> 'writing') = 'object'
    ORDER BY a.id FOR UPDATE OF a`);

  for (const attempt of attempts) {
    const answer = renameWritingNames(attempt.answer, names);

    if (!isDeepStrictEqual(answer, attempt.answer)) {
      // oxlint-disable-next-line no-await-in-loop -- One transaction's connection runs one query at a time.
      await tx
        .update(tables.attempts)
        .set({ answer: storedJson.parse(answer) })
        .where(eq(tables.attempts.id, attempt.id))
        .returning({ id: tables.attempts.id })
        .then(foundRow);
    }
  }
}
