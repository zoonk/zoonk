import { type TransactionClient, eq, foundRow, tables } from "@zoonk/db";
import { z } from "zod";
import { changedExamNames } from "../../library/exams/words/changed-exam-names";
import { changedWordingProblems } from "../../library/exams/words/exam-word-problems";
import { toExamWords } from "../../library/exams/words/exam-words";
import { toExamText } from "../../library/exams/words/learner-exam";
import { lockExamPlans } from "../../library/exams/words/lock-exam-language";
import { renameExamNames } from "../../library/exams/words/rename-exam-names";
import { PRIVATE_CONTENT, toJson } from "../_utils/resolved-change";
import { sharedRowHandler } from "./shared-row";

const wordsSchema = z.record(z.string().min(1), z.string().trim().min(1));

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
  validate: (row, next) => {
    const kept = Object.keys(toExamWords(next.words));
    const removed = Object.keys(toExamWords(row.words)).filter((text) => !kept.includes(text));

    return removed.length > 0 ? "A text's wording can be changed, never removed." : null;
  },
  write: async (tx, id, values) => {
    const current = foundRow(
      await tx.query.examBlueprintWords.findFirst({ where: { id }, with: { examBlueprint: true } }),
    );

    const words = wordsSchema.parse(values.words);
    const exam = toExamText(current.examBlueprint);

    const problems = changedWordingProblems({
      after: words,
      before: toExamWords(current.words),
      exam,
      language: current.language,
    });

    if (problems.length > 0) {
      throw new Error("The new wording would make two of the exam's names read the same.");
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
      exam,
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
