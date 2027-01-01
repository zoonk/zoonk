import { type Exam, type ExamBlueprint } from "@zoonk/db";

type ExamFacts = Pick<Exam, "country" | "identityKey" | "name">;

/** A reading of a notice with what its exam says: the name people call it, its country and its key. */
export type ExamReading = ExamBlueprint & ExamFacts;

/** What a query of readings loads for `toExamReading`. */
export const WITH_EXAM = {
  exam: { columns: { country: true, identityKey: true, name: true } },
} as const;

export type StoredReading = ExamBlueprint & { exam: ExamFacts };

/** One row out of a reading and the exam it's loaded with (`WITH_EXAM`), or some of their columns. */
export function toExamReading<Facts extends Partial<ExamFacts>, Row extends { exam: Facts }>({
  exam,
  ...reading
}: Row): Omit<Row, "exam"> & Row["exam"] {
  return { ...reading, ...exam };
}
