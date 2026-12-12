import "server-only";
import { isDeepStrictEqual } from "node:util";
import { type TransactionClient } from "@zoonk/db";
import { getBaseLanguage } from "@zoonk/utils/languages";
import { examSubjectRenames, translatedExamRenames } from "../../../exams/choices/exam-renames";
import { toExamOutline } from "../../curriculum/exam-curriculum-outline";
import { type ExamText } from "./exam-text";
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

  const translations = await tx.examBlueprintWords.findMany({
    select: { language: true, words: true },
    where: { examBlueprintId, wordingDue: false },
  });

  const locales = new Map<string, ExamWords | null>([
    ...translations.map((row) => [row.language, toExamWords(row.words)] as const),
    [getBaseLanguage(language), null],
  ]);

  await Promise.all(
    [...locales].map(async ([locale, words]) => {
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
