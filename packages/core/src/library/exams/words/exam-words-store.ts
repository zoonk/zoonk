import "server-only";
import { UnusableOutputError } from "@zoonk/ai/unusable-output";
import { type TransactionClient, db, sql, tables } from "@zoonk/db";
import { getBaseLanguage } from "@zoonk/utils/languages";
import { getContentLocale } from "@zoonk/utils/locale";
import { lockSourceBlueprint } from "../../../plans/_utils/plan-source-publication";
import { changedExamNames } from "./changed-exam-names";
import { readPublishedExamText } from "./exam-publication";
import { type ExamText } from "./exam-text";
import { changedWordingProblems } from "./exam-word-problems";
import { type ExamWords, toExamWords } from "./exam-words";
import { lockExamPlans } from "./lock-exam-language";
import { renameExamNames } from "./rename-exam-names";

export async function loadExamWords(
  { examBlueprintId, language }: { examBlueprintId: string; language: string },
  client: TransactionClient = db,
): Promise<ExamWords> {
  const row = await client.query.examBlueprintWords.findFirst({
    columns: { words: true },
    where: { examBlueprintId, language: getBaseLanguage(language) },
  });

  return toExamWords(row?.words);
}

type WriteWords = { exam: ExamText; examBlueprintId: string; language: string; words: ExamWords };

export async function saveExamWords(
  tx: TransactionClient,
  { exam, examBlueprintId, language, words }: WriteWords,
): Promise<ExamWords> {
  const code = getContentLocale(language);

  if (!code) {
    throw new Error("Unsupported exam wording language");
  }

  const snapshot = await tx.query.examBlueprintWords.findFirst({
    columns: { wordedAt: true, words: true },
    where: { examBlueprintId, language: code },
  });

  const prior = toExamWords(snapshot?.words);
  const published = await readPublishedExamText(tx, examBlueprintId);

  const lockPlans = changedExamNames(
    published,
    prior,
    { ...words, ...prior },
    !snapshot?.wordedAt,
  ).plans;

  if (lockPlans) {
    await lockExamPlans(tx, { examBlueprintId, languages: [code] });
  } else {
    await lockSourceBlueprint(tx, examBlueprintId);
  }

  await tx
    .insert(tables.examBlueprintWords)
    .values([{ examBlueprintId, language: code }])
    .onConflictDoNothing();

  const {
    rows: [locked],
  } = await tx.execute<{ words: unknown; worded_at: Date | null }>(sql`
      SELECT words, worded_at FROM exam_blueprint_words
      WHERE exam_blueprint_id = ${examBlueprintId}::uuid AND language = ${code}
      FOR UPDATE`);

  const before = toExamWords(locked?.words);
  const merged = { ...words, ...before };
  const current = await readPublishedExamText(tx, examBlueprintId);
  const changes = { after: merged, before, language: code };
  const first = !locked?.worded_at;

  if (!lockPlans && changedExamNames(current, before, merged, first).plans) {
    throw new Error("The exam changed while its plan names were being locked.");
  }

  const problems = [
    ...changedWordingProblems({ ...changes, exam }),
    ...changedWordingProblems({ ...changes, exam: current }),
  ];

  if (problems.length > 0) {
    throw new UnusableOutputError(
      `${problems.length} of an exam's names would be taken for another in its new wording.`,
    );
  }

  await tx.execute(sql`
      UPDATE exam_blueprint_words
      SET words = ${JSON.stringify(words)}::jsonb || words, updated_at = CURRENT_TIMESTAMP
      WHERE exam_blueprint_id = ${examBlueprintId}::uuid AND language = ${code}`);

  await renameExamNames(tx, {
    after: merged,
    before: first ? {} : before,
    exam: current,
    examBlueprintId,
    first,
    language: code,
  });

  return merged;
}
