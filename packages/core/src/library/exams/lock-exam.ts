import "server-only";
import { type Exam, type TransactionClient, foundRow, sql } from "@zoonk/db";

/**
 * One change to an exam's readings at a time: another run's reading, or staff merging it. The exam
 * it's another name for, when it was merged.
 */
export async function lockExam(tx: TransactionClient, examId: string): Promise<Exam> {
  await tx.execute(sql`SELECT id FROM exams WHERE id = ${examId}::uuid FOR NO KEY UPDATE`);

  const exam = foundRow(await tx.query.exams.findFirst({ where: { id: examId } }));
  return exam.mergedIntoId ? lockExam(tx, exam.mergedIntoId) : exam;
}
