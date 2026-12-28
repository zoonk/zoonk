import "server-only";
import { trackedAnalyticsUserRelationWhere } from "@/data/stats/_utils/analytics-user-filter";
import { requireAdminRouteAccess } from "@/lib/admin-guard";
import { type Filter, asc, count, db, matching, tables } from "@zoonk/db";
import { escapeLike } from "@zoonk/db/utils";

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

async function cachedListExams(limit: number, offset: number, search?: string) {
  "use cache: private";
  await requireAdminRouteAccess();

  const where = search
    ? ({ name: { ilike: `%${escapeLike(search)}%` } } satisfies Filter<"examBlueprints">)
    : undefined;

  const [exams, total] = await Promise.all([
    db.query.examBlueprints.findMany({
      columns: { edition: false, structure: false, topicFrequency: false },
      limit,
      offset,
      orderBy: (row) => [asc(row.name), asc(row.language), asc(row.id)],
      ...(where && { where }),
      with: { pages: { columns: { isPublished: true, language: true, slug: true } } },
    }),
    db.$count(tables.examBlueprints, where && matching.examBlueprints(where)),
  ]);

  const goalsByExam = await countGoals(exams.map((exam) => exam.id));

  return {
    exams: exams.map((exam) => ({ ...exam, totals: { goals: goalsByExam.get(exam.id) ?? 0 } })),
    total,
  };
}

export type ListedExam = Awaited<ReturnType<typeof listExams>>["exams"][number];

export async function listExams({
  limit,
  offset,
  search,
}: {
  limit: number;
  offset: number;
  search?: string;
}) {
  return cachedListExams(limit, offset, search);
}
