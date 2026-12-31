import "server-only";
import { type TransactionClient, asc } from "@zoonk/db";
import { type DraftAskProblem, type DraftAskState } from "@zoonk/db/enums";
import { type DraftReport, draftReportSchema } from "../contract";

export type LessonAsk = {
  problem: DraftAskProblem | null;
  report: DraftReport | null;
  state: DraftAskState;
};

const toReport = (report: unknown) => (report === null ? null : draftReportSchema.parse(report));

/**
 * Our AI's work on a course's lessons, by lesson: its latest ask, and how many pictures one nobody
 * wrote will need, as its course was suggested.
 */
export async function readLessonAsks(
  client: TransactionClient,
  { lessonIds, organizationId }: { lessonIds: readonly string[]; organizationId: string },
): Promise<{ asks: Map<string, LessonAsk>; shots: Map<string, number> }> {
  const ids = { in: [...lessonIds] };

  const [asks, courses] = await Promise.all([
    client.query.brandDraftAsks.findMany({
      columns: { lessonId: true, problem: true, report: true, state: true },
      orderBy: (row) => [asc(row.createdAt), asc(row.id)],
      where: { lessonId: ids, organizationId },
    }),
    client.query.courses.findMany({
      columns: { id: true },
      where: { courseChapters: { chapter: { lessons: { lessonId: ids } } }, organizationId },
    }),
  ]);

  // A suggested course goes by the id of the ask that made it.
  const suggested = await client.query.brandDraftAsks.findMany({
    columns: { report: true },
    where: { id: { in: courses.map(({ id }) => id) }, kind: "course", organizationId },
  });

  return {
    // The latest is last, so it's the one that stays.
    asks: new Map(
      asks.flatMap(({ lessonId, problem, report, state }) =>
        lessonId ? [[lessonId, { problem, report: toReport(report), state }]] : [],
      ),
    ),
    shots: new Map(
      suggested.flatMap(({ report }) => Object.entries(toReport(report)?.shots ?? {})),
    ),
  };
}
