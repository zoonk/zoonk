import { type TransactionClient, sql } from "@zoonk/db";
import { COMPANY_WRITER } from "../../../library/courses/whole-course";
import { type StoredScreens } from "./schema";

/** Which screen each kept or restored one was, and whether it still says the same. */
function listKeptScreens({ after, from: redrawn, proposal, restores }: StoredScreens) {
  return after.screens.flatMap(({ id: to, provenance }, position) => {
    const entry = proposal?.screens[position];

    const from =
      entry && "id" in entry ? entry.id : (redrawn?.[position] ?? restores?.ids[position]);

    return from ? [{ from, isSame: provenance !== null, to }] : [];
  });
}

/** What a model wrote from a screen stays only with the same screen; what a company wrote, always. */
export async function copyKeptAnswers(tx: TransactionClient, change: StoredScreens) {
  const copies = listKeptScreens(change);

  if (copies.length === 0) {
    return;
  }

  await tx.execute(sql`
    WITH screen_copies AS (
      SELECT * FROM unnest(
        ${sql.param(copies.map(({ from }) => from))}::uuid[],
        ${sql.param(copies.map(({ to }) => to))}::uuid[],
        ${sql.param(copies.map(({ isSame }) => isSame))}::boolean[]
      ) AS copies(source_id, target_id, is_same)
    ),
    copied_explanations AS (
      INSERT INTO answer_explanations
        (step_id, language, normalized_answer, explanation, model, prompt_version, run_id, generated_at)
      SELECT target_id, language, normalized_answer, explanation, model, prompt_version, run_id, generated_at
      FROM answer_explanations
      JOIN screen_copies ON step_id = source_id
      WHERE is_same OR model = ${COMPANY_WRITER}
    ),
    copied_drawings AS (
      INSERT INTO tutor_figures
        (step_id, form, status, content, model, prompt_version, run_id, generated_at, updated_at)
      SELECT target_id, form, status, content, model, prompt_version, run_id, generated_at, now()
      FROM tutor_figures
      JOIN screen_copies ON step_id = source_id
      WHERE is_same AND status = 'ready'
        AND NOT (tutor_figures.id = ANY(${sql.param(change.droppedDrawings ?? [])}::uuid[]))
    )
    INSERT INTO tutor_shared_answers
      (step_id, suggestion, question, answer, model, prompt_version, run_id, generated_at)
    SELECT target_id, suggestion, question, answer, model, prompt_version, run_id, generated_at
    FROM tutor_shared_answers
    JOIN screen_copies ON step_id = source_id
    WHERE is_same OR model = ${COMPANY_WRITER}
  `);
}
