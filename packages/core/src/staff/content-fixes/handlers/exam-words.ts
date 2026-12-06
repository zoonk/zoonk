import { sql } from "@zoonk/db";
import { z } from "zod";
import { findExamWordProblems } from "../../../library/exams/words/exam-word-problems";
import { toExamWords } from "../../../library/exams/words/exam-words";
import { toExamText } from "../../../library/exams/words/learner-exam";
import { renameExamNames } from "../../../library/exams/words/rename-exam-names";
import { PRIVATE_CONTENT, toJson } from "../_utils/resolved-change";
import { sharedRowHandler } from "./shared-row";

const wordsSchema = z.record(z.string().min(1), z.string().trim().min(1));

/** Each wording a fix changed, by the wording it replaces: what plans stored it under. */
function listRenames({ after, before }: { after: unknown; before: unknown }) {
  const next = toExamWords(after);

  return new Map(
    Object.entries(toExamWords(before)).flatMap(([text, wording]) => {
      const reworded = next[text];
      return reworded !== undefined && reworded !== wording ? [[wording, reworded] as const] : [];
    }),
  );
}

export const examWordsSet = sharedRowHandler({
  fields: { words: wordsSchema },
  load: async (db, id) => {
    const row = await db.examBlueprintWords.findUnique({
      include: { examBlueprint: true },
      where: { id },
    });

    if (!row) {
      return null;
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
  table: sql`exam_blueprint_words`,
  validate: (row, next) => {
    const kept = Object.keys(toExamWords(next.words));
    const removed = Object.keys(toExamWords(row.words)).filter((text) => !kept.includes(text));

    return removed.length > 0 ? "A text's wording can be changed, never removed." : null;
  },
  write: async (tx, id, values) => {
    const current = await tx.examBlueprintWords.findUniqueOrThrow({
      include: { examBlueprint: true },
      where: { id },
    });

    const words = wordsSchema.parse(values.words);
    const exam = toExamText(current.examBlueprint);
    const known = new Set(findExamWordProblems({ exam, words: toExamWords(current.words) }));

    if (findExamWordProblems({ exam, words }).some((problem) => !known.has(problem))) {
      throw new Error("The new wording would make two of the exam's names read the same.");
    }

    await tx.examBlueprintWords.update({ data: { words }, where: { id } });

    await renameExamNames(tx, {
      examBlueprintId: current.examBlueprintId,
      language: current.language,
      names: listRenames({ after: words, before: current.words }),
    });
  },
});
