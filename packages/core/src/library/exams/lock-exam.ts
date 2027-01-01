import "server-only";
import { type Exam, type TransactionClient, foundRow, sql } from "@zoonk/db";
import { findExam } from "./find-exam";

/**
 * One change to an exam's readings at a time: another run's reading, or staff merging it. The exam
 * it's another name for, when it was merged. Only that one is locked, since a merge writes its other
 * names while it holds it.
 */
export async function lockExam(tx: TransactionClient, examId: string): Promise<Exam> {
  const kept = foundRow((await findExam(examId, tx)) ?? undefined);
  await tx.execute(sql`SELECT id FROM exams WHERE id = ${kept.id}::uuid FOR NO KEY UPDATE`);

  const exam = foundRow(await tx.query.exams.findFirst({ where: { id: kept.id } }));
  return exam.mergedIntoId ? lockExam(tx, exam.mergedIntoId) : exam;
}
