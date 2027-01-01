import "server-only";
import { trackedAnalyticsUserRelationWhere } from "@/data/stats/_utils/analytics-user-filter";
import { requireAdminRouteAccess } from "@/lib/admin-guard";
import { getRequestInstant } from "@zoonk/core/learner/facts/request-instant";
import { type Filter, asc, count, db, matching, tables } from "@zoonk/db";
import { escapeLike } from "@zoonk/db/utils";
import { getNextDate } from "./_utils/next-date";

async function countGoals(examIds: string[]) {
  const rows = await db
    .select({ examId: tables.goals.examId, total: count() })
    .from(tables.goals)
    .where(matching.goals({ examId: { in: examIds }, ...trackedAnalyticsUserRelationWhere }))
    .groupBy(tables.goals.examId);

  return new Map(rows.map((row) => [row.examId, row.total]));
}

/** An exam nobody read a notice for yet has nothing to open, so it isn't listed. */
function findExams(search: string | undefined) {
  const named = { ilike: `%${escapeLike(search ?? "")}%` };

  return {
    readings: true,
    ...(search && { OR: [{ name: named }, { readings: { role: named } }] }),
  } satisfies Filter<"exams">;
}

async function cachedListExams(limit: number, offset: number, search?: string) {
  "use cache: private";
  await requireAdminRouteAccess();

  const where = findExams(search);

  const [exams, total, now] = await Promise.all([
    db.query.exams.findMany({
      limit,
      offset,
      orderBy: (row) => [asc(row.name), asc(row.id)],
      where,
      with: {
        pages: { columns: { isPublished: true, language: true, slug: true } },
        readings: {
          columns: {
            board: true,
            examDate: true,
            id: true,
            language: true,
            nextCheckAt: true,
            role: true,
          },
          orderBy: (row) => [asc(row.role), asc(row.id)],
        },
      },
    }),
    db.$count(tables.exams, matching.exams(where)),
    getRequestInstant(),
  ]);

  const goalsByExam = await countGoals(exams.map((exam) => exam.id));

  return {
    exams: exams.map(({ readings, ...exam }) => ({
      ...exam,
      boards: [...new Set(readings.flatMap(({ board }) => board ?? []))],
      examDate: getNextDate({ dates: readings.map(({ examDate }) => examDate), now }),
      jobs: [...new Set(readings.flatMap(({ role }) => role ?? []))],
      nextCheckAt: getNextDate({ dates: readings.map(({ nextCheckAt }) => nextCheckAt), now }),
      readingIds: readings.map(({ id }) => id),
      totals: { goals: goalsByExam.get(exam.id) ?? 0 },
    })),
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
