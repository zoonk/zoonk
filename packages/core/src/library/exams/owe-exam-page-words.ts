import "server-only";
import { type TransactionClient, eq, tables } from "@zoonk/db";

/**
 * An exam's pages are written from all of its jobs, phases and papers, so one more, or one less,
 * owes them new words (`hasLegacyDetails`). The ones they have stay up until then.
 */
export async function oweExamPageWords(tx: TransactionClient, examId: string): Promise<void> {
  await tx
    .update(tables.courses)
    .set({ detailsRunId: null })
    .where(eq(tables.courses.examId, examId));
}
