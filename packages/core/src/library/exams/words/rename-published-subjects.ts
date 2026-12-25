import "server-only";
import { isDeepStrictEqual } from "node:util";
import { type TransactionClient, eq, foundRow, tables } from "@zoonk/db";
import { getBaseLanguage } from "@zoonk/utils/languages";
import { examSubjectRenames, translatedExamRenames } from "../../../exams/choices/exam-renames";
import { toExamOutline } from "../../curriculum/exam-curriculum-outline";
import { type ExamText } from "./exam-text";
import { changedWordingProblems } from "./exam-word-problems";
import { type ExamWords, localizeExam, toExamWords } from "./exam-words";
import { renamePlanAreas } from "./rename-exam-names";

/** Publication already holds the affected plans. Match the two readings in each plan's own language. */
export async function renamePublishedSubjects(
  tx: TransactionClient,
  {
    before,
    after,
    examBlueprintId,
    language,
  }: { before: ExamText; after: ExamText; examBlueprintId: string; language: string },
) {
  if (isDeepStrictEqual(before.structure.subjects, after.structure.subjects)) {
    return;
  }

  const official = examSubjectRenames({ after: after.structure, before: before.structure });

  const translations = await tx.query.examBlueprintWords.findMany({
    columns: { id: true, language: true, wordingDue: true, words: true },
    where: { examBlueprintId },
  });

  const officialLanguage = getBaseLanguage(language);
  const locales = translations.filter((row) => row.language !== officialLanguage);

  await Promise.all(
    [...locales, null].map(async (row) => {
      const locale = row?.language ?? officialLanguage;
      let words: ExamWords | null = row && toExamWords(row.words);

      // A deferred translation must not leave a saved pick keyed to a label the sweep no longer sees.
      if (row?.wordingDue && words) {
        const previous = words;

        const carried = Object.fromEntries(
          [...official].flatMap(([old, next]) => {
            const known = previous[old];
            return known && !Object.hasOwn(previous, next) ? [[next, known]] : [];
          }),
        );

        const merged = { ...previous, ...carried };

        if (
          Object.keys(carried).length > 0 &&
          changedWordingProblems({ after: merged, before: previous, exam: after, language: locale })
            .length === 0
        ) {
          foundRow(
            await tx
              .update(tables.examBlueprintWords)
              .set({ words: merged })
              .where(eq(tables.examBlueprintWords.id, row.id))
              .returning({ id: tables.examBlueprintWords.id }),
          );

          words = merged;
        }
      }

      const current = localizeExam(after, words);

      const areas = translatedExamRenames({
        after: current.structure,
        before: localizeExam(before, words).structure,
        official,
        words,
      });

      if (areas.size === 0) {
        return;
      }

      const outline = toExamOutline({ ...current, officialRole: after.role });

      await renamePlanAreas(tx, {
        examBlueprintId,
        language: locale,
        names: { areas, topics: new Map() },
        outline,
      });
    }),
  );
}
