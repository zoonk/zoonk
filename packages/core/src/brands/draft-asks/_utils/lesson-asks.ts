import "server-only";
import { type TransactionClient, asc } from "@zoonk/db";
import { type DraftAskProblem, type DraftAskState } from "@zoonk/db/enums";
import { type DraftReport, draftReportSchema } from "../contract";

export type LessonAsk = {
  problem: DraftAskProblem | null;
  report: DraftReport | null;
  state: DraftAskState;
  updatedAt: Date;
};

const toReport = (report: unknown) => (report === null ? null : draftReportSchema.parse(report));

/** Our AI's work on a course's lessons, by lesson: its latest ask. */
export async function readLessonAsks(
  client: TransactionClient,
  { lessonIds, organizationId }: { lessonIds: readonly string[]; organizationId: string },
): Promise<Map<string, LessonAsk>> {
  const asks = await client.query.brandDraftAsks.findMany({
    columns: { lessonId: true, problem: true, report: true, state: true, updatedAt: true },
    orderBy: (row) => [asc(row.createdAt), asc(row.id)],
    where: { lessonId: { in: [...lessonIds] }, organizationId },
  });

  // The latest is last, so it's the one that stays.
  return new Map(
    asks.flatMap(({ lessonId, report, ...ask }) =>
      lessonId ? [[lessonId, { ...ask, report: toReport(report) }]] : [],
    ),
  );
}
