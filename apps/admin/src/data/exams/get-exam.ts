import "server-only";
import { redactSourceTitle } from "@/data/sources/_utils/source-title";
import { trackedAnalyticsUserRelationWhere } from "@/data/stats/_utils/analytics-user-filter";
import { requireAdminRouteAccess } from "@/lib/admin-guard";
import { asc, count, db, matching, tables } from "@zoonk/db";
import { EXAM_JOB_COLUMNS } from "./_utils/named-exam";

async function countGoals(examId: string) {
  const rows = await db
    .select({ examBlueprintId: tables.goals.examBlueprintId, total: count() })
    .from(tables.goals)
    .where(matching.goals({ examId, ...trackedAnalyticsUserRelationWhere }))
    .groupBy(tables.goals.examBlueprintId);

  return new Map(rows.map((row) => [row.examBlueprintId, row.total]));
}

/** An exam with the jobs, phases or papers its notices were read for. Another name for one opens that one. */
export async function getExam(examId: string) {
  "use cache: private";
  await requireAdminRouteAccess();

  const found = await db.query.exams.findFirst({
    columns: { id: true, mergedIntoId: true },
    where: { id: examId },
  });

  const id = found?.mergedIntoId ?? found?.id;

  if (!id) {
    return null;
  }

  const [exam, goals] = await Promise.all([
    db.query.exams.findFirst({
      where: { id },
      with: {
        pages: {
          columns: { id: true, isPublished: true, language: true, slug: true, title: true },
        },
        readings: {
          columns: EXAM_JOB_COLUMNS,
          orderBy: (row) => [asc(row.role), asc(row.id)],
          with: { source: { columns: { id: true, title: true, visibility: true } } },
        },
      },
    }),
    countGoals(id),
  ]);

  if (!exam) {
    return null;
  }

  return {
    ...exam,
    // With the ones whose learner hasn't said which job is theirs.
    goals: [...goals.values()].reduce((sum, total) => sum + total, 0),
    readings: exam.readings.map((reading) => ({
      ...reading,
      goals: goals.get(reading.id) ?? 0,
      source: reading.source ? redactSourceTitle(reading.source) : null,
    })),
  };
}

export type AdminExam = NonNullable<Awaited<ReturnType<typeof getExam>>>;
