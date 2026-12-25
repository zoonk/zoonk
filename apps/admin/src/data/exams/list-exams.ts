import "server-only";
import { trackedAnalyticsUserRelationWhere } from "@/data/stats/_utils/analytics-user-filter";
import { requireAdminRouteAccess } from "@/lib/admin-guard";
import { asc, count, db, matching, tables } from "@zoonk/db";

async function countGoals(examIds: string[]) {
  const rows = await db
    .select({ examBlueprintId: tables.goals.examBlueprintId, total: count() })
    .from(tables.goals)
    .where(
      matching.goals({ examBlueprintId: { in: examIds }, ...trackedAnalyticsUserRelationWhere }),
    )
    .groupBy(tables.goals.examBlueprintId);

  return new Map(rows.map((row) => [row.examBlueprintId, row.total]));
}

async function cachedListExams(limit: number, offset: number) {
  "use cache: private";
  await requireAdminRouteAccess();

  const [exams, total] = await Promise.all([
    db.query.examBlueprints.findMany({
      columns: { edition: false, structure: false, topicFrequency: false },
      limit,
      offset,
      orderBy: (row) => [asc(row.name), asc(row.language), asc(row.id)],
    }),
    db.$count(tables.examBlueprints),
  ]);

  const goalsByExam = await countGoals(exams.map((exam) => exam.id));

  return {
    exams: exams.map((exam) => ({ ...exam, totals: { goals: goalsByExam.get(exam.id) ?? 0 } })),
    total,
  };
}

export type ListedExam = Awaited<ReturnType<typeof listExams>>["exams"][number];

export async function listExams({ limit, offset }: { limit: number; offset: number }) {
  return cachedListExams(limit, offset);
}
