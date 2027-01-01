import "server-only";
import { trackedAnalyticsUserRelationWhere } from "@/data/stats/_utils/analytics-user-filter";
import { requireAdminRouteAccess } from "@/lib/admin-guard";
import { type AdminTarget } from "@/lib/admin-target";
import { formatCount } from "@/lib/format";
import { asc, count, db, matching, tables } from "@zoonk/db";
import { escapeLike } from "@zoonk/db/utils";
import { FACT_SEPARATOR } from "@zoonk/utils/facts";

const TARGETS_PER_SEARCH = 6;

/** The other shared exams a name matches, each with what tells it from its namesakes. */
export async function searchExamTargets(examId: string, query: string): Promise<AdminTarget[]> {
  "use cache: private";
  await requireAdminRouteAccess();

  const exams = await db.query.exams.findMany({
    columns: { id: true, name: true },
    limit: TARGETS_PER_SEARCH,
    orderBy: (row) => [asc(row.name), asc(row.id)],
    where: {
      id: { ne: examId },
      mergedIntoId: { isNull: true },
      name: { ilike: `%${escapeLike(query)}%` },
      visibility: "public",
    },
    with: { readings: { columns: { role: true }, orderBy: { role: "asc" } } },
  });

  const goals = await db
    .select({ examId: tables.goals.examId, total: count() })
    .from(tables.goals)
    .where(
      matching.goals({
        examId: { in: exams.map((exam) => exam.id) },
        ...trackedAnalyticsUserRelationWhere,
      }),
    )
    .groupBy(tables.goals.examId);

  const goalsByExam = new Map(goals.map((row) => [row.examId, row.total]));

  return exams.map(({ id, name, readings }) => ({
    id,
    name,
    note: [
      readings.flatMap(({ role }) => role ?? []).join(", "),
      formatCount(goalsByExam.get(id) ?? 0, "goal"),
    ]
      .filter(Boolean)
      .join(FACT_SEPARATOR),
  }));
}
