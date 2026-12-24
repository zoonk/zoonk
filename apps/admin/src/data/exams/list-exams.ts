import "server-only";
import { trackedAnalyticsUserRelationWhere } from "@/data/stats/_utils/analytics-user-filter";
import { requireAdminRouteAccess } from "@/lib/admin-guard";
import { examEditionSchema } from "@zoonk/core/library/exams/blueprint-contract";
import { asc, count, db, inArray, matching, tables } from "@zoonk/db";

function readEditionYear(edition: unknown): number | null {
  return examEditionSchema.safeParse(edition).data?.year ?? null;
}

/** A relation `totals` would count every exam's rows, not only the page's. */
async function countExamRows(examIds: string[]) {
  const [goals, items] = await Promise.all([
    db
      .select({ examBlueprintId: tables.goals.examBlueprintId, total: count() })
      .from(tables.goals)
      .where(
        matching.goals({ examBlueprintId: { in: examIds }, ...trackedAnalyticsUserRelationWhere }),
      )
      .groupBy(tables.goals.examBlueprintId),
    db
      .select({ examBlueprintId: tables.items.examBlueprintId, total: count() })
      .from(tables.items)
      .where(inArray(tables.items.examBlueprintId, examIds))
      .groupBy(tables.items.examBlueprintId),
  ]);

  const goalsByExam = new Map(goals.map((row) => [row.examBlueprintId, row.total]));
  const itemsByExam = new Map(items.map((row) => [row.examBlueprintId, row.total]));

  return (examId: string) => ({
    goals: goalsByExam.get(examId) ?? 0,
    items: itemsByExam.get(examId) ?? 0,
  });
}

async function cachedListExams(limit: number, offset: number) {
  "use cache: private";
  await requireAdminRouteAccess();

  const [exams, total] = await Promise.all([
    db.query.examBlueprints.findMany({
      columns: { structure: false, topicFrequency: false },
      limit,
      offset,
      orderBy: (row) => [asc(row.name), asc(row.language), asc(row.id)],
    }),
    db.$count(tables.examBlueprints),
  ]);

  const counts = await countExamRows(exams.map((exam) => exam.id));

  return {
    exams: exams.map(({ edition, ...exam }) => ({
      ...exam,
      editionYear: readEditionYear(edition),
      totals: counts(exam.id),
    })),
    total,
  };
}

export type ListedExam = Awaited<ReturnType<typeof listExams>>["exams"][number];

export async function listExams({ limit, offset }: { limit: number; offset: number }) {
  return cachedListExams(limit, offset);
}
