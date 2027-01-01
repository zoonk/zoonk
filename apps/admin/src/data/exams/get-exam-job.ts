import "server-only";
import { redactSourceTitle } from "@/data/sources/_utils/source-title";
import { trackedAnalyticsUserRelationWhere } from "@/data/stats/_utils/analytics-user-filter";
import { requireAdminRouteAccess } from "@/lib/admin-guard";
import { asc, db, eq, matching, tables } from "@zoonk/db";
import { getBaseLanguage } from "@zoonk/utils/languages";

/** What one notice was read for: a job, a phase or a paper of an exam, or the whole exam. */
export async function getExamJob(examBlueprintId: string) {
  "use cache: private";
  await requireAdminRouteAccess();

  const [job, goals, items] = await Promise.all([
    db.query.examBlueprints.findFirst({
      where: { id: examBlueprintId },
      with: {
        exam: {
          with: {
            pages: {
              columns: { id: true, isPublished: true, language: true, slug: true, title: true },
            },
            readings: {
              columns: { id: true, language: true, role: true },
              orderBy: (row) => [asc(row.role), asc(row.id)],
            },
          },
        },
        skillGraphs: {
          columns: {
            generatedAt: true,
            graph: true,
            language: true,
            model: true,
            promptVersion: true,
          },
        },
        source: { columns: { id: true, title: true, visibility: true } },
      },
    }),
    db.$count(
      tables.goals,
      matching.goals({ examBlueprintId, ...trackedAnalyticsUserRelationWhere }),
    ),
    db.$count(tables.items, eq(tables.items.examBlueprintId, examBlueprintId)),
  ]);

  if (!job) {
    return null;
  }

  const { skillGraphs, ...row } = job;

  // An exam has a graph per language its learners read; staff see the one in the notice's own.
  const noticeLanguage = getBaseLanguage(job.language);

  const skillGraph =
    skillGraphs.find((graph) => graph.language === noticeLanguage) ?? skillGraphs[0] ?? null;

  return {
    ...row,
    others: job.exam.readings.filter(({ id }) => id !== job.id),
    skillGraph,
    source: job.source ? redactSourceTitle(job.source) : null,
    totals: { goals, items },
  };
}

export type AdminExamJob = NonNullable<Awaited<ReturnType<typeof getExamJob>>>;
