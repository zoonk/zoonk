import "server-only";
import { type TransactionClient, db, sql } from "@zoonk/db";

/**
 * Pictures, marks, citations and map tags can finish while a repair is running. Only hash what a
 * learner reads and staff can fix: the plan, the lesson's words, its map's ideas and its steps.
 */
export async function readLessonRepairBase(
  { lessonId, version }: { lessonId: string; version: number },
  client: TransactionClient = db,
): Promise<string | null> {
  const {
    rows: [row],
  } = await client.execute<{ fingerprint: string }>(sql`
    SELECT md5(jsonb_build_array(
      lesson.spec,
      lesson.title,
      lesson.description,
      lesson.can_do,
      lesson.summary -> 'shape',
      (
        SELECT jsonb_agg(jsonb_build_array(idea -> 'label', idea -> 'text') ORDER BY position)
        FROM jsonb_array_elements(
          CASE
            WHEN jsonb_typeof(lesson.summary -> 'ideas') = 'array' THEN lesson.summary -> 'ideas'
            ELSE '[]'::jsonb
          END
        ) WITH ORDINALITY AS ideas (idea, position)
      ),
      jsonb_agg(
        jsonb_build_array(
          step.id, step.position, step.kind, step.contract_version, step.content,
          step.skill_id, step.item_id, step.word_id, step.sentence_id
        ) ORDER BY step.position
      )
    )::text) AS fingerprint
    FROM library_lessons AS lesson
    JOIN library_steps AS step ON step.lesson_id = lesson.id
    WHERE lesson.id = ${lessonId}::uuid
      AND step.version = ${version}
      AND step.retired_at IS NULL
      AND NOT step.staged
    GROUP BY lesson.id
  `);

  return row?.fingerprint ?? null;
}
