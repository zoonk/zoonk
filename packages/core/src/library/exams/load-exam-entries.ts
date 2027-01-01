import "server-only";
import { type Exam, type TransactionClient, db } from "@zoonk/db";
import { type ExamEntry, listExamEntries } from "./exam-entries";
import { findExam } from "./find-exam";
import { listExamReadings } from "./find-exam-job";
import { type LearnerExamBlueprint, toLearnerBlueprint } from "./words/learner-exam";

/** An exam with what its notices were read for, in one language. */
export type ExamWithEntries = Pick<Exam, "country" | "id" | "name"> & {
  entries: ExamEntry[];
  readings: LearnerExamBlueprint[];
};

/** Null when the exam is gone. Its name and its entries' are in `language` once it has words in it. */
export async function loadExamEntries(
  {
    examId,
    language,
    linkedBlueprintId,
  }: { examId: string; language: string; linkedBlueprintId?: string | null },
  client: TransactionClient = db,
): Promise<ExamWithEntries | null> {
  const exam = await findExam(examId, client);

  if (!exam) {
    return null;
  }

  const stored = await listExamReadings(
    { examId: exam.id, languages: [language], linkedBlueprintId },
    client,
  );

  const readings = await Promise.all(
    stored.map((blueprint) => toLearnerBlueprint({ blueprint, language }, client)),
  );

  const { country, id } = exam;
  const name = readings[0]?.name ?? exam.name;
  return { country, entries: listExamEntries({ name, readings }), id, name, readings };
}
