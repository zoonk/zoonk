import { type TransactionClient, eq, foundRow, tables } from "@zoonk/db";
import { z } from "zod";
import { changedExamNames } from "../../library/exams/words/changed-exam-names";
import { changedWordingProblems } from "../../library/exams/words/exam-word-problems";
import { type ExamWords, toExamWords } from "../../library/exams/words/exam-words";
import { toExamText } from "../../library/exams/words/learner-exam";
import { lockExamPlans } from "../../library/exams/words/lock-exam-language";
import { renameExamNames } from "../../library/exams/words/rename-exam-names";
import { PRIVATE_CONTENT, toJson } from "../_utils/resolved-change";
import { sharedRowHandler } from "./shared-row";

const wordsSchema = z.record(z.string().min(1), z.string().trim().min(1));

function loadWordsRow(db: TransactionClient, id: string) {
  return db.query.examBlueprintWords
    .findFirst({ where: { id }, with: { examBlueprint: true } })
    .then(foundRow);
}

type WordsRow = Awaited<ReturnType<typeof loadWordsRow>>;

/** Why a wording can't stand, such as two names it would make read the same. */
function wordingProblem(row: WordsRow, words: ExamWords): string | null {
  const problems = changedWordingProblems({
    after: words,
    before: toExamWords(row.words),
    exam: toExamText(row.examBlueprint),
    language: row.language,
  });

  return problems.length > 0 ? `${problems.join(". ")}.` : null;
}

export const examWordsSet = sharedRowHandler({
  fields: { words: wordsSchema },
  load: async (db, id) => {
    const row = await db.query.examBlueprintWords.findFirst({
      where: { id },
      with: { examBlueprint: true },
    });

    if (!row) {
      return;
    }

    const { examBlueprint: blueprint } = row;
    const isShared = blueprint.ownerId === null && blueprint.visibility === "public";

    return {
      problem: isShared ? undefined : PRIVATE_CONTENT,
      roots: { blueprintIds: [blueprint.id] },
      row: { words: toJson(row.words) },
      unit: { id: blueprint.id, kind: "examBlueprint" },
    };
  },
  model: "ExamBlueprintWords",
  rules:
    "Public blueprints with no owner. `words` is the whole map of official text to its wording in the row's language: reword a text, never remove one. Plans, picks, the shared graph and results kept under a changed wording are renamed with it.",
  table: "exam_blueprint_words",
  validate: async (row, next, { db, id }) => {
    const words = toExamWords(next.words);

    const removed = Object.keys(toExamWords(row.words)).filter(
      (text) => !Object.hasOwn(words, text),
    );

    return removed.length > 0
      ? "A text's wording can be changed, never removed."
      : wordingProblem(await loadWordsRow(db, id), words);
  },
  write: async (tx, id, values) => {
    const current = await loadWordsRow(tx, id);
    const words = wordsSchema.parse(values.words);

    // The fix's earlier changes may have changed the exam's text since it was checked.
    const problem = wordingProblem(current, words);

    if (problem) {
      throw new Error(problem);
    }

    foundRow(
      await tx
        .update(tables.examBlueprintWords)
        .set({ words })
        .where(eq(tables.examBlueprintWords.id, id))
        .returning({ id: tables.examBlueprintWords.id }),
    );

    await renameExamNames(tx, {
      after: words,
      before: toExamWords(current.words),
      exam: toExamText(current.examBlueprint),
      examBlueprintId: current.examBlueprintId,
      language: current.language,
    });
  },
});

export async function lockExamWordCorrections(
  tx: TransactionClient,
  examBlueprintId: string,
  changes: readonly {
    id: string;
    fields: readonly { field: string; before: unknown; after: unknown }[];
  }[],
) {
  const rows = await tx.query.examBlueprintWords.findMany({
    where: { examBlueprintId, id: { in: changes.map((change) => change.id) } },
    with: { examBlueprint: true },
  });

  const byId = new Map(rows.map((row) => [row.id, row]));

  const languages = changes.flatMap((change) => {
    const row = byId.get(change.id);
    const field = change.fields.find((item) => item.field === "words");

    return row &&
      field &&
      changedExamNames(
        toExamText(row.examBlueprint),
        toExamWords(field.before),
        toExamWords(field.after),
      ).plans
      ? [row.language]
      : [];
  });

  await lockExamPlans(tx, { examBlueprintId, languages });
}
