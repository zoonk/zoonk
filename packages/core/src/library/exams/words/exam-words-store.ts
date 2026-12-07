import "server-only";
import { type TransactionClient, prisma } from "@zoonk/db";
import { getBaseLanguage } from "@zoonk/utils/languages";
import { getContentLocale } from "@zoonk/utils/locale";
import { lockSourceBlueprint } from "../../../plans/_utils/plan-source-publication";
import { PlanInputWriteConflictError } from "../../_utils/plan-input-write";
import { changedExamNames } from "./changed-exam-names";
import { readPublishedExamText } from "./exam-publication";
import { type ExamText } from "./exam-text";
import { changedWordingProblems } from "./exam-word-problems";
import { type ExamWords, toExamWords } from "./exam-words";
import { lockExamLanguagePlans } from "./lock-exam-language";
import { renameExamNames } from "./rename-exam-names";

/** Its message carries no exam text: a notice read from a learner's own files is private. */
class ExamWordProblemsError extends Error {
  constructor(problems: readonly string[]) {
    super(`${problems.length} of an exam's names would be taken for another in its new wording.`);
    this.name = "ExamWordProblemsError";
  }
}

export async function loadExamWords(
  { examBlueprintId, language }: { examBlueprintId: string; language: string },
  db: TransactionClient = prisma,
): Promise<ExamWords> {
  const row = await db.examBlueprintWords.findUnique({
    select: { words: true },
    where: { blueprintLanguage: { examBlueprintId, language: getBaseLanguage(language) } },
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

  const snapshot = await tx.examBlueprintWords.findUnique({
    select: { wordedAt: true, words: true },
    where: { blueprintLanguage: { examBlueprintId, language: code } },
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
    await lockExamLanguagePlans(tx, examBlueprintId, code);
  } else {
    await lockSourceBlueprint(tx, examBlueprintId);
  }

  await tx.examBlueprintWords.createMany({
    data: [{ examBlueprintId, language: code }],
    skipDuplicates: true,
  });

  const [locked] = await tx.$queryRaw<{ words: unknown; worded_at: Date | null }[]>`
      SELECT words, worded_at FROM exam_blueprint_words
      WHERE exam_blueprint_id = ${examBlueprintId}::uuid AND language = ${code}
      FOR UPDATE`;

  const before = toExamWords(locked?.words);
  const merged = { ...words, ...before };
  const current = await readPublishedExamText(tx, examBlueprintId);
  const changes = { after: merged, before, language: code };
  const first = !locked?.worded_at;

  if (!lockPlans && changedExamNames(current, before, merged, first).plans) {
    throw new PlanInputWriteConflictError(
      "The exam changed while its plan names were being locked.",
    );
  }

  const problems = [
    ...changedWordingProblems({ ...changes, exam }),
    ...changedWordingProblems({ ...changes, exam: current }),
  ];

  if (problems.length > 0) {
    throw new ExamWordProblemsError(problems);
  }

  await tx.$executeRaw`
      UPDATE exam_blueprint_words
      SET words = ${JSON.stringify(words)}::jsonb || words, updated_at = CURRENT_TIMESTAMP
      WHERE exam_blueprint_id = ${examBlueprintId}::uuid AND language = ${code}`;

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
